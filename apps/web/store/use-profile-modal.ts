import { create } from 'zustand';
interface EditModalStore {
  id?: string,
  focusField?: 'bio' | 'cover';
  isOpen: boolean;
  onOpen: (id: string, focusField?: EditModalStore['focusField']) => void;
  onClose: () => void;
}

export const useProfileModal = create<EditModalStore>((set) => ({
  id: undefined,
  isOpen: false,
  onOpen: (id, focusField) => set({ isOpen: true, id, focusField }),
  onClose: () => set({ isOpen: false, id: undefined, focusField: undefined }),
}));
