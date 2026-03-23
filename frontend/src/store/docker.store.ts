import { create } from 'zustand';
import type { DockerImage, DockerContainer, DockerfileResult, HITLCheckItem } from '@docker-toolkit/types';

type HITLState = 'PENDING_REVIEW' | 'APPROVED' | 'BUILD_COMPLETE' | 'PUSH_READY';

interface DockerStore {
  // Images
  images: DockerImage[];
  setImages: (images: DockerImage[]) => void;

  // Containers
  containers: DockerContainer[];
  setContainers: (containers: DockerContainer[]) => void;

  // Current generation
  currentGeneration: (DockerfileResult & {
    checksum: string;
    lintIssues: import('@docker-toolkit/types').LintIssue[];
    hitlChecklist: HITLCheckItem[];
  }) | null;
  setCurrentGeneration: (gen: DockerStore['currentGeneration']) => void;

  // HITL state
  hitlState: HITLState;
  setHitlState: (state: HITLState) => void;
  approvalToken: string | null;
  setApprovalToken: (token: string | null) => void;
  hitlChecklist: HITLCheckItem[];
  updateChecklistItem: (id: string, checked: boolean) => void;
  resetHitl: () => void;

  // Build output
  buildLogs: string[];
  appendBuildLog: (line: string) => void;
  clearBuildLogs: () => void;
  lastBuiltTag: string | null;
  setLastBuiltTag: (tag: string | null) => void;

  // Active tab
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const useDockerStore = create<DockerStore>((set, get) => ({
  images: [],
  setImages: (images) => set({ images }),

  containers: [],
  setContainers: (containers) => set({ containers }),

  currentGeneration: null,
  setCurrentGeneration: (gen) => set({ currentGeneration: gen }),

  hitlState: 'PENDING_REVIEW',
  setHitlState: (state) => set({ hitlState: state }),

  approvalToken: null,
  setApprovalToken: (token) => set({ approvalToken: token }),

  hitlChecklist: [],
  updateChecklistItem: (id, checked) =>
    set((state) => ({
      hitlChecklist: state.hitlChecklist.map((item) =>
        item.id === id ? { ...item, checked } : item
      ),
      // Reset approval if any change happens
      hitlState: 'PENDING_REVIEW',
      approvalToken: null,
    })),

  resetHitl: () =>
    set({
      hitlState: 'PENDING_REVIEW',
      approvalToken: null,
      hitlChecklist: get().currentGeneration?.hitlChecklist ?? [],
    }),

  buildLogs: [],
  appendBuildLog: (line) =>
    set((state) => ({ buildLogs: [...state.buildLogs.slice(-500), line] })),
  clearBuildLogs: () => set({ buildLogs: [] }),

  lastBuiltTag: null,
  setLastBuiltTag: (tag) => set({ lastBuiltTag: tag }),

  activeTab: 'generate',
  setActiveTab: (tab) => set({ activeTab: tab }),
}));
