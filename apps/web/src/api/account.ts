import type {
  ImportResult,
  LegacyImportInput,
  MainGoalPut,
  MeDto,
  OnboardingInput,
  PrivacyPatch,
  ProfilePatch,
  SettingsPatch,
} from '@lockin/shared';
import { api } from './client';

export const accountApi = {
  me: () => api<MeDto>('/me'),
  patchProfile: (p: ProfilePatch) => api<MeDto>('/me', { method: 'PATCH', json: p }),
  patchSettings: (s: SettingsPatch) => api<MeDto>('/me/settings', { method: 'PATCH', json: s }),
  patchPrivacy: (p: PrivacyPatch) => api<MeDto>('/me/privacy', { method: 'PATCH', json: p }),
  putMainGoal: (g: MainGoalPut) => api<MeDto>('/me/main-goal', { method: 'PUT', json: g }),
  achieveMainGoal: () => api<MeDto>('/me/main-goal/achieve', { method: 'POST' }),
  reopenMainGoal: () => api<MeDto>('/me/main-goal/reopen', { method: 'POST' }),
  clearMainGoal: () => api<MeDto>('/me/main-goal', { method: 'DELETE' }),
  onboarding: (o: OnboardingInput) => api<MeDto>('/me/onboarding', { method: 'POST', json: o }),
  changePassword: (current: string, next: string) =>
    api<void>('/auth/change-password', { method: 'POST', json: { current, next } }),
  exportAll: () => api<Record<string, unknown>>('/export'),
  importLegacy: (body: LegacyImportInput) =>
    api<ImportResult>('/import/legacy', { method: 'POST', json: body }),
  deleteAccount: (confirm: string, password: string) =>
    api<void>('/account', { method: 'DELETE', json: { confirm, password } }),
};
