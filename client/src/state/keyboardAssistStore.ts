import { create } from 'zustand';
import type {
  KeyPressFeedback,
  TypingCue,
} from '../keyboard/keyboardModel';

export interface KeyboardAssistRuntimeState {
  cue: TypingCue;
  feedback: (KeyPressFeedback & { timestamp: number }) | null;
  setCue: (cue: TypingCue) => void;
  setFeedback: (feedback: (KeyPressFeedback & { timestamp: number }) | null) => void;
  reset: () => void;
}

export const IDLE_TYPING_CUE: TypingCue = Object.freeze({
  targetWord: null,
  typedPrefix: '',
  nextKey: null,
  mode: 'idle',
});

export const useKeyboardAssistStore = create<KeyboardAssistRuntimeState>((set) => ({
  cue: IDLE_TYPING_CUE,
  feedback: null,
  setCue: (cue) => set({ cue }),
  setFeedback: (feedback) => set({ feedback }),
  reset: () => set({ cue: IDLE_TYPING_CUE, feedback: null }),
}));
