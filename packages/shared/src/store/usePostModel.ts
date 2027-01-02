import {
  PostSnapshotDTO,
  RootType,
  SharePostSnapshotDTO,
  TargetType,
} from '../types';
import { create } from 'zustand';

/* =========================
   Reaction Modal
========================= */
interface ReactionModalState {
  isOpen: boolean;
  targetId?: string;
  targetType?: TargetType;

  openModal: (payload: { targetId: string; targetType: TargetType }) => void;
  closeModal: () => void;
}

export const useReactionModal = create<ReactionModalState>((set) => ({
  isOpen: false,
  targetId: undefined,
  targetType: undefined,

  openModal: ({ targetId, targetType }) =>
    set({ isOpen: true, targetId, targetType }),

  closeModal: () =>
    set({ isOpen: false, targetId: undefined, targetType: undefined }),
}));

/* =========================
   Comment Modal
========================= */
interface CommentModalState {
  isOpen: boolean;
  rootId?: string;
  rootType?: RootType;
  userId?: string;
  data?: PostSnapshotDTO | SharePostSnapshotDTO;

  openModal: (payload: {
    rootId: string;
    rootType: RootType;
    userId: string;
    data: PostSnapshotDTO | SharePostSnapshotDTO;
  }) => void;

  closeModal: () => void;
}

export const useCommentModal = create<CommentModalState>((set) => ({
  isOpen: false,
  rootId: undefined,
  rootType: undefined,

  openModal: ({ rootId, rootType, userId, data }) =>
    set({ isOpen: true, rootId, rootType, userId, data }),

  closeModal: () =>
    set({
      isOpen: false,
      rootId: undefined,
      rootType: undefined,
      userId: undefined,
      data: undefined,
    }),
}));

/* =========================
   Delete Comment Modal
========================= */
interface DeleteCommentModalState {
  isOpen: boolean;
  commentId?: string;
  rootId?: string;

  openModal: (payload: { rootId: string; commentId: string }) => void;
  closeModal: () => void;
}

export const useDeleteCommentModal = create<DeleteCommentModalState>((set) => ({
  isOpen: false,
  commentId: undefined,
  rootId: undefined,

  openModal: ({ rootId, commentId }) =>
    set({ isOpen: true, rootId, commentId }),

  closeModal: () =>
    set({ isOpen: false, rootId: undefined, commentId: undefined }),
}));

/* =========================
   Share Modal
========================= */
interface CreateShareModalState {
  isOpen: boolean;
  postId?: string;

  openModal: (postId: string) => void;
  closeModal: () => void;
}

export const useCreateShareModal = create<CreateShareModalState>((set) => ({
  isOpen: false,
  postId: undefined,

  openModal: (postId) => set({ isOpen: true, postId }),

  closeModal: () => set({ isOpen: false, postId: undefined }),
}));

/* =========================
   Share List Modal
========================= */
interface ShareListModalState {
  isOpen: boolean;
  postId?: string;

  openModal: (postId: string) => void;
  closeModal: () => void;
}

export const useShareListModal = create<ShareListModalState>((set) => ({
  isOpen: false,
  postId: undefined,

  openModal: (postId) => set({ isOpen: true, postId }),

  closeModal: () => set({ isOpen: false, postId: undefined }),
}));

/* =========================
   Share Bottom Sheet Modal
========================= */
interface ShareBottomSheetStoreState {
  isOpen: boolean;
  postId: string | null;

  open: (postId: string) => void;
  close: () => void;
}

export const useShareBottomSheetStore = create<ShareBottomSheetStoreState>(
  (set) => ({
    isOpen: false,
    postId: null,

    open: (postId) => set({ isOpen: true, postId }),
    close: () => set({ isOpen: false, postId: null }),
  }),
);

/* =========================
   Report Modal
========================= */
interface ReportModalStoreState {
  isOpen: boolean;
  targetId: string | null;
  targetType: TargetType | null;

  open: (payload: { targetId: string; targetType: TargetType }) => void;
  close: () => void;
}

export const useReportModalStore = create<ReportModalStoreState>((set) => ({
  isOpen: false,
  targetId: null,
  targetType: null,

  open: ({ targetId, targetType }) =>
    set({ isOpen: true, targetId, targetType }),

  close: () =>
    set({
      isOpen: false,
      targetId: null,
      targetType: null,
    }),
}));

/* =========================
   Post Edit History Modal
========================= */
interface PostEditHistoryModalStoreState {
  isOpen: boolean;
  postId: string | null;

  open: (postId: string) => void;
  close: () => void;
}

export const usePostEditHistoryModalStore =
  create<PostEditHistoryModalStoreState>((set) => ({
    isOpen: false,
    postId: null,

    open: (postId) => set({ isOpen: true, postId }),

    close: () =>
      set({
        isOpen: false,
        postId: null,
      }),
  }));

/* =========================
   Update Post Modal
========================= */
interface UpdatePostModalState {
  isOpen: boolean;
  postId?: string;

  openModal: (postId: string) => void;
  closeModal: () => void;
}

export const useUpdatePostModal = create<UpdatePostModalState>((set) => ({
  isOpen: false,
  postId: undefined,

  openModal: (postId) => set({ isOpen: true, postId }),

  closeModal: () => set({ isOpen: false, postId: undefined }),
}));

/* =========================
   Update Share Modal
========================= */
interface UpdateSharePostModalState {
  isOpen: boolean;
  shareId?: string;

  openModal: (shareId: string) => void;
  closeModal: () => void;
}

export const useUpdateSharePostModal = create<UpdateSharePostModalState>(
  (set) => ({
    isOpen: false,
    shareId: undefined,

    openModal: (shareId) => set({ isOpen: true, shareId }),

    closeModal: () => set({ isOpen: false, shareId: undefined }),
  }),
);

/* =========================
   Delete Post Modal
========================= */
interface DeletePostModalState {
  isOpen: boolean;
  postId?: string;
  shareId?: string;
  isShare?: boolean;

  openModal: (payload: {
    postId: string;
    isShare?: boolean;
    shareId?: string;
  }) => void;

  closeModal: () => void;
}

export const useDeletePostModal = create<DeletePostModalState>((set) => ({
  isOpen: false,
  postId: undefined,
  shareId: undefined,
  isShare: undefined,

  openModal: ({ postId, isShare, shareId }) =>
    set({ isOpen: true, postId, isShare, shareId }),

  closeModal: () =>
    set({
      isOpen: false,
      postId: undefined,
      shareId: undefined,
      isShare: undefined,
    }),
}));
