import { useAuth } from "@clerk/expo";
import {
  CallType,
  type ConversationWithParticipantsDTO,
  MediaType,
  type MessageDTO,
  useChatStore,
  useConversation,
  useCurrentUser,
  useDeleteMessage,
  useMarkConversationAsRead,
  useMessages,
  usePresenceStore,
  useSendMessage,
  useUploadOptional,
  useUser,
} from "@repo/shared";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as Clipboard from "expo-clipboard";
import { File as ExpoFile } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import TrackPlayer from "react-native-track-player";
import { useLocalSearchParams } from "expo-router";
import { Spinner } from "heroui-native/spinner";
import { useToast } from "heroui-native/toast";
import React from "react";
import { View, Platform } from "react-native";

import {
  type ChatComposerAttachment,
  inferMediaType,
} from "~/components/chat/chat-attachment-utils";
import { ChatComposer } from "~/components/chat/chat-composer";
import {
  compareMessagesAscending,
  getConversationLastSeenMap,
  getConversationName,
  getConversationOtherParticipant,
  getConversationOtherUserId,
} from "~/components/chat/chat-helpers";
import { ConversationHeader } from "~/components/chat/conversation-screen/conversation-header";
import { ConversationInfoSheet } from "~/components/chat/conversation-screen/conversation-info-sheet";
import { ConversationMessageList } from "~/components/chat/conversation-screen/conversation-message-list";
import { MessageActionSheet } from "~/components/chat/conversation-screen/message-action-sheet";
import { PrimaryButton, SecondaryButton } from "~/components/ui/app-button";
import { AppAlert, type AppAlertVariant } from "~/components/ui/app-alert";
import { AppModal } from "~/components/ui/app-modal";
import { AppScreen } from "~/components/ui/app-screen";
import { AppToast, type AppToastData } from "~/components/ui/app-toast";

import { AppKeyboardAvoidingView } from "~/components/ui/app-keyboard-avoiding-view";
import { useCallActions } from "~/hooks/use-call-actions";

import { pickLibraryMediaAssets, pickSingleImage } from "~/lib/media-picker";
import { useNativeConversationRealtime } from "~/providers/chat-realtime-provider";
import { usePresenceChannel } from "~/providers/presence-provider";

const MAX_ATTACHMENTS = 6;

const createAttachmentId = () =>
  `attachment:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const buildFileDescriptor = (params: {
  uri: string;
  name: string;
  mimeType?: string;
}) => ({
  uri: params.uri,
  name: params.name,
  type: params.mimeType || "application/octet-stream",
});

const ensureAttachmentLimit = (
  currentCount: number,
  nextCount: number,
): boolean => currentCount + nextCount <= MAX_ATTACHMENTS;

type ConversationScreenAlert = {
  title: string;
  description: string;
  variant: AppAlertVariant;
};

export default function ChatConversationScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const { userId } = useAuth();
  const { toast } = useToast();
  const uploadService = useUploadOptional();
  const { data: currentUser } = useCurrentUser();
  const { replyTo, setReplyTo, clearReply } = useChatStore();
  const [composerValue, setComposerValue] = React.useState("");
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [selectedMessage, setSelectedMessage] = React.useState<MessageDTO | null>(
    null,
  );
  const [messagePendingDelete, setMessagePendingDelete] =
    React.useState<MessageDTO | null>(null);
  const [screenAlert, setScreenAlert] =
    React.useState<ConversationScreenAlert | null>(null);
  const [attachments, setAttachments] = React.useState<
    ChatComposerAttachment[]
  >([]);
  const isRecordingRef = React.useRef(false);
  const isRecordingActionInFlightRef = React.useRef(false);
  const [isRecordingLocal, setIsRecordingLocal] = React.useState(false);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const { data: conversation, isLoading: isConversationLoading } =
    useConversation(conversationId ?? "", {
      enabled: Boolean(conversationId),
    });
  const {
    data: messagesPage,
    isLoading: isMessagesLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useMessages(conversationId ?? "", {
    limit: 30,
  });

  const { mutateAsync: sendMessage } = useSendMessage(
    conversationId ?? "",
  );
  const { mutateAsync: deleteMessage, isPending: isDeletingMessage } =
    useDeleteMessage(conversationId ?? "");
  const { mutate: markConversationAsRead } = useMarkConversationAsRead();

  const otherUserId = React.useMemo(() => {
    if (!conversation) {
      return null;
    }

    return getConversationOtherUserId(conversation, userId ?? null);
  }, [conversation, userId]);

  const { data: otherUser } = useUser(otherUserId ?? "", {
    enabled: Boolean(otherUserId),
  });
  const presence = usePresenceStore((state) =>
    otherUserId ? state.getById(otherUserId) : undefined,
  );

  const fetchedMessages = React.useMemo(() => {
    const items = messagesPage?.pages.flatMap((page) => page.data) ?? [];
    return [...items].sort(compareMessagesAscending);
  }, [messagesPage?.pages]);

  const participantIds = React.useMemo(() => {
    return (conversation?.participants ?? []).filter(
      (participantId) => participantId !== userId,
    );
  }, [conversation?.participants, userId]);

  const isHiddenForMe = React.useMemo(() => {
    if (!userId) {
      return false;
    }

    return Boolean(conversation?.hiddenFor?.includes(userId));
  }, [conversation?.hiddenFor, userId]);

  usePresenceChannel(participantIds);

  const { messages, handleReachedBottom } = useNativeConversationRealtime({
    conversationId,
    isHiddenForMe,
    fetchedMessages,
    markConversationAsRead,
  });

  const { startCall, joinOngoingCall, endCall } = useCallActions();

  const otherParticipant = React.useMemo(() => {
    if (!conversation) {
      return null;
    }

    return getConversationOtherParticipant(conversation, userId ?? null);
  }, [conversation, userId]);

  const participantMap = React.useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl?: string }>();
    const conversationWithParticipants = conversation as
      | ConversationWithParticipantsDTO
      | undefined;

    if (Array.isArray(conversationWithParticipants?.participantDetails)) {
      conversationWithParticipants.participantDetails.forEach((participant) => {
        map.set(participant.id, {
          name: participant.name?.trim() || "Người dùng",
          avatarUrl: participant.avatarUrl,
        });
      });
    }

    if (currentUser?.id) {
      const ownName =
        `${currentUser.firstName} ${currentUser.lastName}`.trim() || "Bạn";
      map.set(currentUser.id, {
        name: ownName,
        avatarUrl: currentUser.avatarUrl,
      });
    }

    if (otherUser?.id) {
      const otherName =
        `${otherUser.firstName} ${otherUser.lastName}`.trim() || "Người dùng";
      map.set(otherUser.id, {
        name: otherName,
        avatarUrl: otherUser.avatarUrl,
      });
    }

    return map;
  }, [conversation, currentUser, otherUser]);

  const lastSeenMap = React.useMemo(
    () => getConversationLastSeenMap(conversation?.lastSeenMessageId as never),
    [conversation?.lastSeenMessageId],
  );

  const showToast = React.useCallback(
    (value: AppToastData) => {
      toast.show({
        component: (toastProps) => <AppToast toast={value} toastProps={toastProps} />,
      });
    },
    [toast],
  );

  const handleStartCall = React.useCallback(
    async (type: CallType) => {
      if (!conversationId) return;
      const result = await startCall(conversationId, type);
      if (!result.ok) {
        showToast({
          title: 'Không thể tạo cuộc gọi',
          message: result.message,
          variant: 'error',
        });
      }
    },
    [conversationId, startCall, showToast],
  );

  const conversationName = conversation
    ? getConversationName(conversation, otherUser ?? otherParticipant)
    : "Cuộc trò chuyện";

  const isRecording = isRecordingLocal || recorderState.isRecording;

  const recordingDurationMs = React.useMemo(() => {
    if (
      typeof recorderState.durationMillis === "number" &&
      Number.isFinite(recorderState.durationMillis) &&
      recorderState.durationMillis > 0
    ) {
      return Math.round(recorderState.durationMillis);
    }
    const currentTime = (audioRecorder as { currentTime?: number }).currentTime;
    return typeof currentTime === "number" && Number.isFinite(currentTime)
      ? Math.round(currentTime * 1000)
      : 0;
  }, [audioRecorder, recorderState.durationMillis]);

  React.useEffect(() => {
    clearReply();
    setSelectedMessage(null);
    setMessagePendingDelete(null);
    setScreenAlert(null);
  }, [clearReply, conversationId]);

  const showScreenAlert = React.useCallback(
    (value: ConversationScreenAlert) => {
      setScreenAlert(value);
    },
    [],
  );

  const ensureUploadsEnabled = React.useCallback(() => {
    if (uploadService) {
      return true;
    }

    showScreenAlert({
      title: "Thiếu cấu hình upload",
      description:
        "Dịch vụ tải tệp chưa sẵn sàng. Vui lòng thử lại sau.",
      variant: "warning",
    });
    return false;
  }, [showScreenAlert, uploadService]);

  const appendAttachments = React.useCallback(
    (nextItems: ChatComposerAttachment[]) => {
      if (nextItems.length === 0) {
        return;
      }

      setAttachments((current) => {
        if (!ensureAttachmentLimit(current.length, nextItems.length)) {
          showScreenAlert({
            title: "Vượt quá giới hạn",
            description: `Mỗi tin nhắn chỉ gửi tối đa ${MAX_ATTACHMENTS} tệp.`,
            variant: "warning",
          });
          return current;
        }

        return [...current, ...nextItems];
      });
    },
    [showScreenAlert],
  );

  const handlePickMedia = React.useCallback(async () => {
    if (!ensureUploadsEnabled()) {
      return;
    }

    const assets = await pickLibraryMediaAssets({
      permissionAlert: {
        title: "Cần quyền truy cập thư viện",
        message: "Hãy cho phép truy cập ảnh và video để gửi media.",
      },
      mediaTypes: ["images", "videos"],
      selectionLimit: Math.max(1, MAX_ATTACHMENTS - attachments.length),
    });

    if (assets.length === 0) {
      return;
    }

    const mappedAttachments = assets.map((asset) => {
      const type = asset.type === "video" ? MediaType.VIDEO : MediaType.IMAGE;
      const name =
        asset.fileName ||
        `${type === MediaType.VIDEO ? "video" : "image"}-${Date.now()}`;
      const mimeType =
        asset.mimeType ||
        (type === MediaType.VIDEO ? "video/mp4" : "image/jpeg");

      return {
        id: createAttachmentId(),
        type,
        name,
        mimeType,
        size: asset.fileSize,
        durationMs: asset.duration ?? undefined,
        previewUri: asset.uri,
        uploadFile: {
          file: {
            ...buildFileDescriptor({
              uri: asset.uri,
              name,
              mimeType,
            }),
            size: asset.fileSize ?? undefined,
            duration:
              typeof asset.duration === "number" && Number.isFinite(asset.duration)
                ? Math.round(asset.duration / 1000)
                : undefined,
          },
          type,
          previewUri: asset.uri,
          duration:
            typeof asset.duration === "number" && Number.isFinite(asset.duration)
              ? Math.round(asset.duration / 1000)
              : undefined,
        },
      } satisfies ChatComposerAttachment;
    });

    appendAttachments(mappedAttachments);
  }, [appendAttachments, attachments.length, ensureUploadsEnabled]);

  const handlePickCamera = React.useCallback(async () => {
    if (!ensureUploadsEnabled()) {
      return;
    }

    const asset = await pickSingleImage({
      source: "camera",
      permissionAlert: {
        title: "Cần quyền truy cập camera",
        message: "Hãy cho phép camera để chụp ảnh gửi trong cuộc trò chuyện.",
      },
      allowsEditing: false,
    });

    if (!asset) {
      return;
    }

    const name = asset.fileName || `image-${Date.now()}.jpg`;
    const mimeType = asset.mimeType || "image/jpeg";

    appendAttachments([
      {
        id: createAttachmentId(),
        type: MediaType.IMAGE,
        name,
        mimeType,
        size: asset.fileSize,
        previewUri: asset.uri,
        uploadFile: {
          file: {
            ...buildFileDescriptor({
              uri: asset.uri,
              name,
              mimeType,
            }),
            size: asset.fileSize ?? undefined,
          },
          type: MediaType.IMAGE,
          previewUri: asset.uri,
        },
      } satisfies ChatComposerAttachment,
    ]);
  }, [appendAttachments, ensureUploadsEnabled]);

  const handlePickFile = React.useCallback(async () => {
    if (!ensureUploadsEnabled()) {
      return;
    }

    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
      type: "*/*",
    });

    if (result.canceled) {
      return;
    }

    const mappedAttachments = result.assets.map((asset) => {
      const type = inferMediaType(asset.mimeType, asset.name);

      return {
        id: createAttachmentId(),
        type,
        name: asset.name,
        mimeType: asset.mimeType ?? undefined,
        size: asset.size ?? undefined,
        previewUri: type === MediaType.IMAGE ? asset.uri : undefined,
        uploadFile: {
          file: {
            ...buildFileDescriptor({
              uri: asset.uri,
              name: asset.name,
              mimeType: asset.mimeType ?? undefined,
            }),
            size: asset.size ?? undefined,
          },
          type,
          previewUri: type === MediaType.IMAGE ? asset.uri : undefined,
        },
      } satisfies ChatComposerAttachment;
    });

    appendAttachments(mappedAttachments);
  }, [appendAttachments, ensureUploadsEnabled]);

  const handleToggleRecording = React.useCallback(async () => {
    if (isRecordingActionInFlightRef.current) {
      return;
    }
    if (!ensureUploadsEnabled()) {
      return;
    }

    isRecordingActionInFlightRef.current = true;
    try {
      const currentlyRecording =
        isRecordingLocal || recorderState.isRecording || audioRecorder.isRecording;

      if (currentlyRecording) {
        const capturedDurationMs = recordingDurationMs;
        await audioRecorder.stop();
        setIsRecordingLocal(false);
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });

        const rawRecordedUri = audioRecorder.uri;
        if (!rawRecordedUri) {
          showToast({
            title: "Không thể lưu bản ghi âm",
            message: "Vui lòng thử ghi âm lại.",
            variant: "error",
          });
          return;
        }

        const recordedUri = rawRecordedUri.startsWith("/")
          ? `file://${rawRecordedUri}`
          : rawRecordedUri;
        let recordedSize: number | undefined;
        try {
          const recordedFile = new ExpoFile(recordedUri);
          if (!recordedFile.exists || recordedFile.size <= 0) {
            showToast({
              title: "Bản ghi âm trống",
              message:
                "Không thu được âm thanh. Hãy kiểm tra micro đang bật và ghi âm ít nhất 1 giây.",
              variant: "warning",
            });
            return;
          }
          recordedSize = Math.round(recordedFile.size);
        } catch (fsError) {
          console.warn("[Chat] Could not stat recorded audio file:", fsError);
        }

        const fileName = `voice-note-${Date.now()}.m4a`;
        const durationSeconds =
          typeof capturedDurationMs === "number" &&
          Number.isFinite(capturedDurationMs) &&
          capturedDurationMs > 0
            ? Math.max(1, Math.round(capturedDurationMs / 1000))
            : undefined;
        appendAttachments([
          {
            id: createAttachmentId(),
            type: MediaType.AUDIO,
            name: fileName,
            mimeType: "audio/m4a",
            size: recordedSize,
            durationMs: capturedDurationMs,
            previewUri: recordedUri,
            uploadFile: {
              file: {
                ...buildFileDescriptor({
                  uri: recordedUri,
                  name: fileName,
                  mimeType: "audio/m4a",
                }),
                size: recordedSize,
                duration: durationSeconds,
              },
              type: MediaType.AUDIO,
              previewUri: recordedUri,
              duration: durationSeconds,
            },
          },
        ]);
        return;
      }

      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        showScreenAlert({
          title: "Cần quyền micro",
          description:
            "Hãy cho phép truy cập micro để ghi âm trong cuộc trò chuyện.",
          variant: "warning",
        });
        return;
      }

      if (!ensureAttachmentLimit(attachments.length, 1)) {
        showScreenAlert({
          title: "Vượt quá giới hạn",
          description: `Mỗi tin nhắn chỉ gửi tối đa ${MAX_ATTACHMENTS} tệp.`,
          variant: "warning",
        });
        return;
      }

      await TrackPlayer.pause().catch(() => undefined);
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      await audioRecorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
      audioRecorder.record();
      setIsRecordingLocal(true);
    } catch (error) {
      console.error("[Chat] Audio recording error:", error);
      setIsRecordingLocal(false);
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
      }).catch(() => undefined);
      showToast({
        title: "Không thể ghi âm",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Vui lòng kiểm tra quyền micro và thử lại.",
        variant: "error",
      });
    } finally {
      isRecordingActionInFlightRef.current = false;
    }
  }, [
    appendAttachments,
    attachments.length,
    audioRecorder,
    ensureUploadsEnabled,
    isRecordingLocal,
    recorderState.isRecording,
    recordingDurationMs,
    showScreenAlert,
    showToast,
  ]);

  const handleRemoveAttachment = React.useCallback((attachmentId: string) => {
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== attachmentId),
    );
  }, []);

  React.useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  React.useEffect(() => {
    return () => {
      if (isRecordingRef.current) {
        void audioRecorder.stop().catch(() => undefined);
        void setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        }).catch(() => undefined);
      }
    };
  }, [audioRecorder]);

  const handleSend = React.useCallback(async () => {
    const content = composerValue.trim();
    if (!conversationId || (content.length === 0 && attachments.length === 0)) {
      return;
    }

    const draftValue = composerValue;
    const draftAttachments = attachments;
    const draftReplyTo = replyTo;

    // Clear composer immediately for smooth optimistic send without locking keyboard
    setComposerValue("");
    setAttachments([]);
    clearReply();

    try {
      await sendMessage({
        conversationId,
        content,
        replyTo: draftReplyTo?._id,
        uploadFiles: draftAttachments.map((attachment) => attachment.uploadFile),
      });
    } catch (error) {
      console.error("Failed to send message:", error);
      // Restore draft if user has not started typing a new message
      setComposerValue((current) => (current.length === 0 ? draftValue : current));
      setAttachments((current) => (current.length === 0 ? draftAttachments : current));
      if (draftReplyTo) {
        setReplyTo(draftReplyTo);
      }
      showToast({
        title: "Không thể gửi tin nhắn",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Vui lòng kiểm tra kết nối mạng và thử lại.",
        variant: "error",
      });
    }
  }, [attachments, clearReply, composerValue, conversationId, replyTo, sendMessage, setReplyTo, showToast]);

  const handleLongPressMessage = React.useCallback((message: MessageDTO) => {
    setSelectedMessage(message);
  }, []);

  const handleCopyMessage = React.useCallback(async () => {
    const content = selectedMessage?.content?.trim();
    if (!content) {
      return;
    }

    try {
      await Clipboard.setStringAsync(content);
      showToast({
        title: "Đã sao chép",
        message: "Nội dung tin nhắn đã được lưu vào bộ nhớ tạm.",
        variant: "success",
      });
      setSelectedMessage(null);
    } catch (error) {
      console.error("Failed to copy message:", error);
      showToast({
        title: "Không thể sao chép",
        message: "Vui lòng thử lại sau.",
        variant: "error",
      });
    }
  }, [selectedMessage?.content, showToast]);

  const handleReplyMessage = React.useCallback(() => {
    if (!selectedMessage || selectedMessage.isDeleted) {
      return;
    }

    setReplyTo(selectedMessage);
    setSelectedMessage(null);
  }, [selectedMessage, setReplyTo]);

  const handleDeleteMessage = React.useCallback(() => {
    const message = selectedMessage;
    if (!message || message.senderId !== userId) {
      return;
    }

    setSelectedMessage(null);
    setMessagePendingDelete(message);
  }, [selectedMessage, userId]);

  const handleConfirmDeleteMessage = React.useCallback(async () => {
    if (!messagePendingDelete) {
      return;
    }

    try {
      await deleteMessage(messagePendingDelete._id);
      setMessagePendingDelete(null);
      showToast({
        title: "Đã xóa tin nhắn",
        variant: "success",
      });
    } catch (error) {
      console.error("Failed to delete message:", error);
      showToast({
        title: "Không thể xóa tin nhắn",
        message: "Vui lòng thử lại sau.",
        variant: "error",
      });
    }
  }, [deleteMessage, messagePendingDelete, showToast]);

  return (
    <AppScreen className="px-0 py-0">
      <AppKeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-app-bg dark:bg-app-bg-dark"
      >
          <ConversationHeader
            conversation={conversation}
            conversationName={conversationName}
            directAvatarUrl={otherUser?.avatarUrl ?? otherParticipant?.avatarUrl}
            presence={presence}
            onOpenDrawer={() => {
              setDrawerOpen(true);
            }}
            onStartCall={handleStartCall}
            onJoinCall={(callId) => joinOngoingCall(callId, CallType.VIDEO)}
            onEndCall={(callId, isGroup) => endCall(callId, isGroup)}
          />

          {isConversationLoading ? (
            <View className="flex-1 items-center justify-center">
              <Spinner size="sm" color="default" />
            </View>
          ) : (
            <ConversationMessageList
              messages={messages}
              currentUserId={userId}
              participantMap={participantMap}
              lastSeenMap={lastSeenMap}
              isLoading={isMessagesLoading}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              onLoadEarlier={() => {
                void fetchNextPage();
              }}
              onReachedBottom={handleReachedBottom}
              onLongPressMessage={handleLongPressMessage}
            />
          )}

          {screenAlert ? (
            <View className="px-4 pb-3">
              <AppAlert
                title={screenAlert.title}
                description={screenAlert.description}
                variant={screenAlert.variant}
                onClose={() => {
                  setScreenAlert(null);
                }}
              />
            </View>
          ) : null}

          <ChatComposer
            value={composerValue}
            attachments={attachments}
            replyTo={replyTo}
            onChange={setComposerValue}
            onPickCamera={handlePickCamera}
            onPickMedia={handlePickMedia}
            onPickFile={handlePickFile}
            onToggleRecording={handleToggleRecording}
            onRemoveAttachment={handleRemoveAttachment}
            onClearReply={clearReply}
            onSend={() => {
              void handleSend();
            }}
            isRecording={isRecording}
            recordingDurationMs={recordingDurationMs}
            disabled={isDeletingMessage || !conversationId || isHiddenForMe}
          />

          <ConversationInfoSheet
            visible={drawerOpen}
            onClose={() => {
              setDrawerOpen(false);
            }}
            conversation={conversation}
            conversationName={conversationName}
            currentUserId={userId}
            directAvatarUrl={otherUser?.avatarUrl ?? otherParticipant?.avatarUrl}
            presence={presence}
          />

          <MessageActionSheet
            visible={Boolean(selectedMessage)}
            message={selectedMessage}
            isOwn={selectedMessage?.senderId === userId}
            onClose={() => {
              setSelectedMessage(null);
            }}
            onCopy={() => {
              void handleCopyMessage();
            }}
            onReply={handleReplyMessage}
            onDelete={handleDeleteMessage}
          />

          <AppModal
            visible={Boolean(messagePendingDelete)}
            onClose={() => {
              if (!isDeletingMessage) {
                setMessagePendingDelete(null);
              }
            }}
            variant="danger"
            title="Xác nhận xóa tin nhắn"
            description="Tin nhắn này sẽ bị xóa khỏi cuộc trò chuyện. Hành động này không thể hoàn tác."
            dismissible={!isDeletingMessage}
            footer={
              <>
                <PrimaryButton
                  label="Xóa tin nhắn"
                  onPress={() => {
                    void handleConfirmDeleteMessage();
                  }}
                  loading={isDeletingMessage}
                  disabled={isDeletingMessage}
                  className="bg-rose-600"
                />
                <SecondaryButton
                  label="Hủy"
                  onPress={() => {
                    setMessagePendingDelete(null);
                  }}
                  disabled={isDeletingMessage}
                />
              </>
            }
          />
        </AppKeyboardAvoidingView>
    </AppScreen>
  );
}
