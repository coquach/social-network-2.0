'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  CallControls,
  CallingState,
  SpeakerLayout,
  StreamCall,
  StreamTheme,
  StreamVideo,
  useCallStateHooks,
  useCall,
} from '@stream-io/video-react-sdk';
import { useCallClient } from '@/providers/call-provider';
import { useCallActions } from '@/hooks/use-call-actions';
import { Loader2, Users, Minimize2, Maximize2, X, Mic, MicOff, Video, VideoOff, MonitorUp, PhoneOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useConversation, useUser } from '@repo/shared';
import { useAuth } from '@clerk/nextjs';
import Image from 'next/image';
import { useSocket } from '@/components/providers/socket-provider';

export default function CallPage() {
  const { callId } = (useParams() as { callId: string } | null) ?? {};
  const searchParams = useSearchParams();
  const type = searchParams?.get('type') || 'video';
  
  const client = useCallClient();
  const [call, setCall] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const hasJoined = useRef(false);

  useEffect(() => {
    if (!client || !callId || hasJoined.current) return;
    hasJoined.current = true;

    const currentCall = client.call('default', callId);
    
    const initCall = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const isCaller = searchParams.get('isCaller') === 'true';
        const isGroup = searchParams.get('isGroup') === 'true';

        // For 1-on-1 calls, the caller waits for the receiver to accept before joining.
        // Everyone else (receivers answering, or group calls) joins immediately.
        if (!isCaller || isGroup) {
          await currentCall.join();
          
          if (type === 'audio') {
            await currentCall.camera.disable();
          } else {
            await currentCall.camera.enable();
          }
          await currentCall.microphone.enable();
        } else {
          // 1-on-1 Caller: Just get the call state to monitor it, do not join yet.
          await currentCall.get();
        }
        
        setCall(currentCall);
      } catch (err: any) {
        console.error('Failed to init call:', err);
        setError('Không thể tham gia cuộc gọi hoặc cuộc gọi đã kết thúc.');
        setTimeout(() => window.close(), 3000);
      }
    };

    initCall();
  }, [client, callId, type]);

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold mb-4">{error}</h1>
        <button 
          onClick={() => window.close()}
          className="px-6 py-2 bg-sky-500 rounded-full font-medium hover:bg-sky-600 transition"
        >
          Đóng cửa sổ
        </button>
      </div>
    );
  }

  if (!client || !call) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 text-sky-500 animate-spin" />
        <p className="text-neutral-400 font-medium">Đang thiết lập kết nối an toàn...</p>
      </div>
    );
  }

  return (
    <StreamVideo client={client}>
      <StreamCall call={call}>
        <CallViewContent />
      </StreamCall>
    </StreamVideo>
  );
}

function CallViewContent() {
  const { useCallCallingState, useParticipants } = useCallStateHooks();
  const callingState = useCallCallingState();
  const participants = useParticipants();
  const { endCall } = useCallActions();
  const call = useCall();

  const [callEnded, setCallEnded] = useState(false);
  const [isAccepted, setIsAccepted] = useState(false);
  const isJoiningRef = useRef(false);

  const ensureJoined = useCallback(async () => {
    if (!call || isJoiningRef.current) return;
    const state = call.state.callingState;
    if (state === CallingState.JOINED || state === CallingState.JOINING) {
      return;
    }
    isJoiningRef.current = true;
    try {
      await call.join();
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('type') === 'audio') {
        await call.camera.disable();
      } else {
        await call.camera.enable();
      }
      await call.microphone.enable();
    } finally {
      isJoiningRef.current = false;
    }
  }, [call]);

  // Deduplicate participants by userId so each user appears only once
  // even if multiple Stream sessions exist briefly (e.g. Strict Mode / reconnect / multi-tab).
  const uniqueParticipants = useMemo(() => {
    const byUserId = new Map<string, (typeof participants)[number]>();
    for (const participant of participants) {
      const key = participant.userId || participant.sessionId;
      const existing = byUserId.get(key);
      if (!existing) {
        byUserId.set(key, participant);
        continue;
      }
      const existingTracks = existing.publishedTracks?.length ?? 0;
      const nextTracks = participant.publishedTracks?.length ?? 0;
      if (nextTracks > existingTracks) {
        byUserId.set(key, participant);
      }
    }
    return Array.from(byUserId.values());
  }, [participants]);

  const allowedSessionIds = useMemo(
    () => new Set(uniqueParticipants.map((p) => p.sessionId)),
    [uniqueParticipants],
  );

  const filterUniqueParticipants = useCallback(
    (participant: (typeof participants)[number]) =>
      allowedSessionIds.has(participant.sessionId),
    [allowedSessionIds],
  );

  // Close window when call ends from Stream SDK state
  useEffect(() => {
    if (callingState === CallingState.LEFT) {
      setCallEnded(true);
    }
  }, [callingState]);

  // Handle backend broadcast when other person ends/rejects the call
  const { chatSocket } = useSocket();
  useEffect(() => {
    if (!chatSocket) return;

    const handleCallEnded = (payload: any) => {
      const callIdParam = window.location.pathname.split('/').pop() || '';
      if (payload.callId === callIdParam || payload.id === callIdParam || payload._id === callIdParam) {
        setCallEnded(true);
      }
    };
    
    const handleCallAccepted = async (payload: any) => {
      const callIdParam = window.location.pathname.split('/').pop() || '';
      if (payload.callId === callIdParam || payload.id === callIdParam || payload._id === callIdParam) {
        try {
          await ensureJoined();
        } catch (e) {
          console.error('Failed to join after accepted:', e);
        } finally {
          setIsAccepted(true);
        }
      }
    };

    chatSocket.on('call.ended', handleCallEnded);
    chatSocket.on('call.rejected', handleCallEnded);
    chatSocket.on('call.accepted', handleCallAccepted);
    return () => {
      chatSocket.off('call.ended', handleCallEnded);
      chatSocket.off('call.rejected', handleCallEnded);
      chatSocket.off('call.accepted', handleCallAccepted);
    };
  }, [chatSocket, ensureJoined]);

  // Fallback: Check Stream joined participants (NOT invited members) in case socket event was missed
  useEffect(() => {
    if (!call || isAccepted) return;

    const triggerJoin = async () => {
      try {
        await ensureJoined();
      } catch (e) {
        console.error('[CallPage] Stream auto-join error:', e);
      } finally {
        setIsAccepted(true);
      }
    };

    const joinIfAccepted = async () => {
      const otherActiveParticipants = (call.state.participants || []).filter(
        (p: any) => p.userId && p.userId !== call.currentUserId,
      );
      const otherSessionParticipants = (
        call.state.session?.participants || []
      ).filter(
        (p: any) => p.user?.id && p.user.id !== call.currentUserId,
      );
      if (
        otherActiveParticipants.length > 0 ||
        otherSessionParticipants.length > 0
      ) {
        await triggerJoin();
      }
    };

    void joinIfAccepted();

    const unsubStarted = call.on('call.session_started', () => {
      void joinIfAccepted();
    });
    const unsubJoined = call.on('call.session_participant_joined', (event: any) => {
      const joinedUserId = event?.participant?.user?.id;
      if (joinedUserId && joinedUserId !== call.currentUserId) {
        void triggerJoin();
      } else {
        void joinIfAccepted();
      }
    });

    return () => {
      unsubStarted();
      unsubJoined();
    };
  }, [call, isAccepted, ensureJoined]);

  if (callEnded) {
    return <CallEndedView />;
  }

  const searchParams = new URLSearchParams(window.location.search);
  const isCaller = searchParams.get('isCaller') === 'true';
  const isGroup = searchParams.get('isGroup') === 'true';
  const conversationId = searchParams.get('conversationId');
  const isDialingView = isCaller && !isGroup && !isAccepted && conversationId;

  return (
    <StreamTheme className="h-full flex flex-col relative group bg-neutral-950 select-none">
      {/* Messenger-style Immersive Header */}
      {!isDialingView && (
        <div
          data-testid="call-live-header"
          className="absolute top-0 left-0 right-0 z-30 p-8 flex justify-between items-start pointer-events-none group-hover:opacity-100 opacity-0 transition-opacity duration-500"
        >
          <div className="flex items-center gap-4 pointer-events-auto">
            <div className="bg-neutral-900/60 backdrop-blur-2xl border border-white/10 rounded-2xl px-5 py-2.5 shadow-2xl flex items-center gap-4 animate-in slide-in-from-top-2 duration-700">
               <div className="flex items-center gap-2.5 pr-4 border-r border-white/10">
                  <div className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                  </div>
                  <span className="text-[10px] font-black tracking-[0.2em] text-rose-500 uppercase leading-none">Live</span>
               </div>
               
               <div className="flex items-center gap-4">
                  <CallTimer />
                  <div className="h-3 w-[1px] bg-white/10" />
                  <div className="flex items-center gap-2 text-neutral-300">
                     <Users className="h-3.5 w-3.5" />
                     <span data-testid="call-participant-count" className="text-[11px] font-bold tabular-nums leading-none">{uniqueParticipants.length}</span>
                  </div>
               </div>
            </div>
          </div>

          {/* Window Controls (Fake) */}
          <div className="flex gap-2 pointer-events-auto animate-in slide-in-from-top-2 duration-700 delay-100">
             <button 
               onClick={() => window.close()}
               className="h-10 w-10 flex items-center justify-center rounded-2xl bg-neutral-900/60 backdrop-blur-2xl border border-white/10 hover:bg-white/10 transition-all shadow-xl"
             >
               <X size={18} className="text-white/70" />
             </button>
          </div>
        </div>
      )}

      {/* Main Content: Video Grid / Speaker / Dialing View */}
      <div className="flex-1 flex items-center justify-center relative overflow-hidden">
        <div className="w-full h-full max-w-7xl mx-auto">
          {isDialingView ? (
            <PopupDialingView
              conversationId={conversationId || undefined}
              onCancel={async () => {
                const callIdParam = window.location.pathname.split('/').pop() || '';
                try {
                  await endCall(callIdParam, false);
                } catch(e) {}
                window.close();
              }}
            />
          ) : (
            <SpeakerLayout filterParticipants={filterUniqueParticipants} />
          )}
        </div>
      </div>

      {/* Floating Messenger Controls */}
      {!isDialingView && (
        <div className="absolute bottom-12 left-0 right-0 z-30 flex justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-4 group-hover:translate-y-0 pointer-events-none">
          <div className="pointer-events-auto bg-neutral-900/90 backdrop-blur-3xl px-10 py-5 rounded-[2.5rem] border border-white/10 shadow-[0_25px_70px_rgba(0,0,0,0.8)] flex items-center gap-8 ring-1 ring-white/5">
            <CustomCallControls 
              onLeave={async () => {
                const urlParams = new URLSearchParams(window.location.search);
                const isGroupParam = urlParams.get('isGroup') === 'true';
                const callIdParam = window.location.pathname.split('/').pop() || '';
                try {
                  await endCall(callIdParam, isGroupParam);
                } catch(e) {}
                window.close();
              }} 
            />
          </div>
        </div>
      )}
      
      {/* Corner Overlays for a cinematic feel */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80 pointer-events-none opacity-40" />
      <div className="absolute inset-0 shadow-[inset_0_0_150px_rgba(0,0,0,0.5)] pointer-events-none" />
    </StreamTheme>
  );
}

function CallTimer() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const format = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <span className="text-[11px] font-mono font-bold text-white/90 tabular-nums tracking-wider leading-none">
      {format(seconds)}
    </span>
  );
}

function CustomCallControls({ onLeave }: { onLeave: () => void }) {
  const call = useCall();
  const { useCameraState, useMicrophoneState, useScreenShareState } = useCallStateHooks();
  
  const { status: camStatus } = useCameraState();
  const { status: micStatus } = useMicrophoneState();
  const { status: screenStatus } = useScreenShareState();
  
  const isCamEnabled = camStatus === 'enabled';
  const isMicEnabled = micStatus === 'enabled';
  const isScreenEnabled = screenStatus === 'enabled';

  if (!call) return null;

  return (
    <div data-testid="call-controls" className="flex items-center gap-6">
      <button
        type="button"
        aria-label={isMicEnabled ? 'Tắt micro' : 'Bật micro'}
        aria-pressed={isMicEnabled}
        data-testid="call-toggle-mic"
        data-enabled={String(isMicEnabled)}
        onClick={() => call.microphone.toggle()}
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 shadow-lg",
          isMicEnabled 
            ? "bg-white/10 hover:bg-white/20 text-white" 
            : "bg-white text-black"
        )}
      >
        {isMicEnabled ? <Mic size={24} /> : <MicOff size={24} />}
      </button>

      <button
        type="button"
        aria-label={isCamEnabled ? 'Tắt camera' : 'Bật camera'}
        aria-pressed={isCamEnabled}
        data-testid="call-toggle-cam"
        data-enabled={String(isCamEnabled)}
        onClick={() => call.camera.toggle()}
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 shadow-lg",
          isCamEnabled 
            ? "bg-white/10 hover:bg-white/20 text-white" 
            : "bg-white text-black"
        )}
      >
        {isCamEnabled ? <Video size={24} /> : <VideoOff size={24} />}
      </button>

      <button
        type="button"
        aria-label="Chia sẻ màn hình"
        aria-pressed={isScreenEnabled}
        data-testid="call-toggle-screen"
        onClick={() => call.screenShare.toggle()}
        className={cn(
          "w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 active:scale-95 shadow-lg",
          isScreenEnabled 
            ? "bg-sky-500 hover:bg-sky-400 text-white" 
            : "bg-white/10 hover:bg-white/20 text-white"
        )}
      >
        <MonitorUp size={24} />
      </button>

      <div className="w-[1px] h-8 bg-white/10 mx-2" />

      <button
        type="button"
        aria-label="Kết thúc cuộc gọi"
        data-testid="call-end-btn"
        onClick={onLeave}
        className="w-16 h-12 rounded-[1.5rem] bg-rose-500 hover:bg-rose-600 flex items-center justify-center text-white transition-all duration-200 active:scale-95 shadow-lg shadow-rose-500/20"
      >
        <PhoneOff size={24} />
      </button>
    </div>
  );
}

function PopupDialingView({
  onCancel,
  conversationId,
}: {
  onCancel: () => void;
  conversationId?: string;
}) {
  const { data: conversation } = useConversation(conversationId || '');
  const { userId } = useAuth();
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    const totalMs = 30000;
    const interval = 100;
    let elapsed = 0;
    const timer = setInterval(() => {
      elapsed += interval;
      const newProgress = Math.max(0, 1 - elapsed / totalMs);
      setProgress(newProgress);
      if (newProgress === 0) clearInterval(timer);
    }, interval);
    return () => clearInterval(timer);
  }, []);

  const isGroup = conversation?.isGroup;
  const otherParticipantId = conversation?.participants?.find(
    (p: string) => p !== userId,
  );
  const { data: otherUser } = useUser(otherParticipantId || '', {
    enabled: !isGroup && !!otherParticipantId,
  });

  const avatarUrl = isGroup
    ? conversation?.groupAvatar?.url
    : otherUser?.avatarUrl;
  const name =
    (isGroup
      ? conversation?.groupName
      : otherUser
        ? `${otherUser.firstName || ''} ${otherUser.lastName || ''}`.trim() ||
          'Người dùng'
        : 'Đang kết nối...') || 'Đang kết nối...';

  const timeLeftSeconds = Math.ceil(progress * 30);

  return (
    <div
      data-testid="call-ended-view"
      className="flex flex-col items-center justify-center p-12 text-white h-full w-full bg-neutral-950"
    >
      <div className="relative mb-12">
        <div className="w-44 h-44 rounded-full border-4 border-rose-500/10 flex items-center justify-center overflow-hidden bg-neutral-900 shadow-2xl ring-[12px] ring-neutral-900">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={name}
              width={176}
              height={176}
              className="object-cover"
            />
          ) : (
            <div className="text-5xl font-bold text-neutral-600">
              {name.charAt(0)}
            </div>
          )}
        </div>
        <svg
          className="absolute -inset-2 -rotate-90 pointer-events-none"
          width="192"
          height="192"
        >
          <circle
            cx="96"
            cy="96"
            r="92"
            stroke="currentColor"
            strokeWidth="4"
            fill="transparent"
            className="text-rose-500 transition-all duration-100 ease-linear"
            style={{
              strokeDasharray: 578,
              strokeDashoffset: 578 * (1 - progress),
            }}
          />
        </svg>
      </div>

      <h2 className="text-4xl font-bold mb-2 text-center tracking-tight">
        {name}
      </h2>
      <p className="text-neutral-500 text-xs mb-10 tracking-[0.3em] uppercase font-black opacity-70">
        Đang đổ chuông...
      </p>

      <div className="font-mono text-2xl text-neutral-400 bg-white/5 px-6 py-2 rounded-full border border-white/5 mb-16 shadow-inner">
        00:{timeLeftSeconds.toString().padStart(2, '0')}
      </div>

      <div className="flex flex-col items-center gap-4">
        <button
          type="button"
          aria-label="Hủy cuộc gọi"
          data-testid="call-cancel-btn"
          onClick={onCancel}
          className="w-20 h-20 rounded-full bg-rose-600 flex items-center justify-center hover:bg-rose-700 transition-all shadow-[0_15px_40px_rgba(225,29,72,0.4)] active:scale-90 group"
        >
          <PhoneOff
            size={36}
            className="group-hover:rotate-12 transition-transform duration-300"
          />
        </button>
        <span className="text-[11px] font-black text-neutral-500 uppercase tracking-[0.2em] opacity-80">
          Hủy cuộc gọi
        </span>
      </div>
    </div>
  );
}

function CallEndedView() {
  const searchParams = new URLSearchParams(window.location.search);
  const conversationId = searchParams.get('conversationId');
  const { data: conversation } = useConversation(conversationId || '');
  const { userId } = useAuth();
  
  const isGroup = conversation?.isGroup;
  const otherParticipantId = conversation?.participants?.find(
    (p: string) => p !== userId,
  );
  const { data: otherUser } = useUser(otherParticipantId || '', {
    enabled: !isGroup && !!otherParticipantId,
  });

  const avatarUrl = isGroup
    ? conversation?.groupAvatar?.url
    : otherUser?.avatarUrl;
  const name =
    (isGroup
      ? conversation?.groupName
      : otherUser
        ? `${otherUser.firstName || ''} ${otherUser.lastName || ''}`.trim() ||
          'Người dùng'
        : 'Cuộc gọi') || 'Cuộc gọi';

  return (
    <div
      data-testid="call-ended-view"
      className="flex flex-col items-center justify-center p-12 text-white h-full w-full bg-neutral-950"
    >
      <div className="relative mb-10">
        <div className="w-32 h-32 rounded-full border border-white/10 flex items-center justify-center overflow-hidden bg-neutral-900 shadow-2xl">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={name}
              width={128}
              height={128}
              className="object-cover grayscale brightness-75"
            />
          ) : (
            <div className="text-4xl font-bold text-neutral-600">
              {name.charAt(0)}
            </div>
          )}
        </div>
        <div className="absolute -bottom-2 -right-2 w-12 h-12 bg-neutral-800 rounded-full flex items-center justify-center border-4 border-neutral-950 shadow-lg">
           <PhoneOff size={24} className="text-rose-500" />
        </div>
      </div>

      <h2 className="text-3xl font-bold mb-2 text-center tracking-tight">
        {name}
      </h2>
      <p className="text-rose-500 mb-12 font-medium tracking-wide">
        Cuộc gọi đã kết thúc
      </p>

      <button
        onClick={() => window.close()}
        className="px-8 py-3 bg-white/10 hover:bg-white/20 text-white rounded-full font-semibold transition-all active:scale-95 shadow-md"
      >
        Đóng cửa sổ
      </button>
    </div>
  );
}
