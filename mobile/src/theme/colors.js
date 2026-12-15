export const LIGHT_COLORS = {
  isDark: false,

  // Crisp Academic Surfaces
  bgPrimary: '#F4F6FA',
  bgSecondary: '#FFFFFF',
  bgCard: '#FFFFFF',
  bgCardHover: '#F1F5F9',
  bgGlass: '#EEF2F7',
  bgGlassHover: '#E2E8F0',

  // Institutional Royal Indigo-Blue Brand
  brandNavy: '#1E3A8A',
  accentBlue: '#1D4ED8',
  accentBlueGlow: 'rgba(29, 78, 216, 0.09)',
  accentBlueBorder: 'rgba(29, 78, 216, 0.24)',
  accentPurple: '#4F46E5',
  accentPurpleBg: 'rgba(79, 70, 229, 0.10)',
  accentPurpleBorder: 'rgba(79, 70, 229, 0.25)',
  accentCyan: '#0284C7',
  accentGreen: '#059669',

  // Semantic Status Tokens
  present: '#059669',
  presentBg: '#ECFDF5',
  presentBorder: '#A7F3D0',
  presentText: '#065F46',

  absent: '#DC2626',
  absentBg: '#FEF2F2',
  absentBorder: '#FECACA',
  absentText: '#991B1B',

  warning: '#D97706',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#92400E',

  // Typography & Borders
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',

  borderSubtle: '#E2E8F0',
  borderStrong: '#CBD5E1',
  overlayBackdrop: 'rgba(15, 23, 42, 0.45)',
};

export const DARK_COLORS = {
  isDark: true,

  // High-Contrast Academic Slate Surfaces
  bgPrimary: '#0B1120',
  bgSecondary: '#111827',
  bgCard: '#161F33',
  bgCardHover: '#1E293B',
  bgGlass: 'rgba(255, 255, 255, 0.06)',
  bgGlassHover: 'rgba(255, 255, 255, 0.11)',

  // Institutional Royal Blue Brand (Dark)
  brandNavy: '#1E3A8A',
  accentBlue: '#3B82F6',
  accentBlueGlow: 'rgba(59, 130, 246, 0.16)',
  accentBlueBorder: 'rgba(59, 130, 246, 0.36)',
  accentPurple: '#6366F1',
  accentPurpleBg: 'rgba(99, 102, 241, 0.16)',
  accentPurpleBorder: 'rgba(99, 102, 241, 0.36)',
  accentCyan: '#0EA5E9',
  accentGreen: '#10B981',

  // Semantic Status Tokens
  present: '#10B981',
  presentBg: 'rgba(16, 185, 129, 0.14)',
  presentBorder: 'rgba(16, 185, 129, 0.36)',
  presentText: '#34D399',

  absent: '#F87171',
  absentBg: 'rgba(239, 68, 68, 0.14)',
  absentBorder: 'rgba(239, 68, 68, 0.36)',
  absentText: '#FCA5A5',

  warning: '#FBBF24',
  warningBg: 'rgba(245, 158, 11, 0.14)',
  warningBorder: 'rgba(245, 158, 11, 0.36)',
  warningText: '#FCD34D',

  // Typography & Borders
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',

  borderSubtle: 'rgba(148, 163, 184, 0.16)',
  borderStrong: 'rgba(148, 163, 184, 0.28)',
  overlayBackdrop: 'rgba(2, 6, 23, 0.72)',
};

export const SHADOWS = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  elevated: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 6,
  },
};

// Default export for legacy references
export const COLORS = LIGHT_COLORS;
