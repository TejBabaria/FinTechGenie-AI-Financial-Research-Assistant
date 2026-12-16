const theme = {
  colors: {
    primary: '#6C63FF',
    secondary: '#FF6584',
    accent: '#43BCCD',
    background: '#F9FAFB',
    cardBg: '#FFFFFF',
    text: '#1F2937',
    textLight: '#6B7280',
    border: '#E5E7EB',
    success: '#10B981',
    error: '#EF4444',
    warning: '#F59E0B',
  },
  shadows: {
    small: '0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.24)',
    medium: '0 4px 6px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.08)',
    large: '0 10px 15px rgba(0, 0, 0, 0.1), 0 4px 6px rgba(0, 0, 0, 0.05)',
    xl: '0 20px 25px rgba(0, 0, 0, 0.1), 0 10px 10px rgba(0, 0, 0, 0.04)',
  },
  borderRadius: {
    small: '0.25rem',
    medium: '0.5rem',
    large: '1rem',
    xl: '2rem',
    full: '9999px',
  },
  breakpoints: {
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
  },
  transitions: {
    default: 'all 0.3s ease',
    fast: 'all 0.15s ease',
    slow: 'all 0.5s ease',
  },
};

// Light theme (Clean Bright + #0066EB Brand Blue)
export const lightTheme = {
  colors: {
    primary: '#0066EB',
    secondary: '#3478E5',
    background: '#F5F7FC',
    backgroundAlt: '#EDF2FA',
    cardBg: '#FFFFFF',
    elevated: '#FFFFFF',
    inputBg: '#FFFFFF',
    text: '#182230',
    textLight: '#596579',
    textMuted: '#596579',
    border: '#DFE5EF',
    error: '#DC2626',
    success: '#16A34A',
    warning: '#D97706',
  },
  gradients: {
    brand: 'linear-gradient(135deg, #0066EB, #60A5FA)',
    section: 'linear-gradient(135deg, #EAF2FF, #F0ECFF)',
    accent: 'linear-gradient(135deg, #3B82F6, #8B5CF6)',
  },
  shadows: {
    small: '0 1px 3px rgba(0, 0, 0, 0.1)',
    medium: '0 4px 6px rgba(0, 0, 0, 0.05), 0 1px 3px rgba(0, 0, 0, 0.1)',
    large: '0 10px 15px rgba(0, 0, 0, 0.1), 0 4px 6px rgba(0, 0, 0, 0.05)',
  },
  borderRadius: {
    small: '0.25rem',
    medium: '0.5rem',
    large: '1rem',
    full: '9999px',
  },
  transitions: {
    default: 'all 0.2s ease-in-out',
  },
  // Add spacing values
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    xxl: '3rem',
  },
  // Add breakpoints for responsive design
  breakpoints: {
    xs: '480px',
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
  }
};

// Dark theme (Premium Navy + Multi-Surface Hierarchy)
export const darkTheme = {
  colors: {
    primary: '#3B82F6',
    secondary: '#60A5FA',
    background: '#0B0F19',
    backgroundAlt: '#101827',
    cardBg: '#151D2B',
    elevated: '#1B2638',
    inputBg: '#111A29',
    text: '#F1F5F9',
    textLight: '#A0AEC0',
    textMuted: '#77849A',
    border: '#293449',
    error: '#F87171',
    success: '#34D399',
    warning: '#FBBF24',
  },
  gradients: {
    brand: 'linear-gradient(135deg, #0066EB, #60A5FA)',
    section: 'linear-gradient(180deg, #101D35, #111827, #0B0F19)',
    card: 'linear-gradient(135deg, #172C49, #151D2B)',
    accent: 'linear-gradient(135deg, #3B82F6, #8B5CF6)',
  },
  shadows: {
    small: '0 1px 3px rgba(0, 0, 0, 0.3)',
    medium: '0 4px 6px rgba(0, 0, 0, 0.2), 0 1px 3px rgba(0, 0, 0, 0.3)',
    large: '0 10px 15px rgba(0, 0, 0, 0.2), 0 4px 6px rgba(0, 0, 0, 0.2)',
  },
  borderRadius: {
    small: '0.25rem',
    medium: '0.5rem',
    large: '1rem',
    full: '9999px',
  },
  transitions: {
    default: 'all 0.2s ease-in-out',
  },
  // Add spacing values (same as light theme)
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    xxl: '3rem',
  },
  // Add breakpoints for responsive design (same as light theme)
  breakpoints: {
    xs: '480px',
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
  }
};

export default theme;