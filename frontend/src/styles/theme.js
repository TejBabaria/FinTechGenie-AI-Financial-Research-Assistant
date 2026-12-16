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

// Light theme (FactWise-inspired warm stone + ink-blue accent)
export const lightTheme = {
  colors: {
    primary: '#0066eb',
    secondary: '#005ecb',
    background: '#f4f7ff',
    backgroundAlt: '#ffffff',
    cardBg: '#ffffff',
    text: '#20242c',
    textLight: '#566070',
    border: 'rgba(25, 33, 46, 0.12)',
    error: '#dc2626',
    success: '#16a34a',
    warning: '#d97706',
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

// Dark theme (FactWise obsidian dark)
export const darkTheme = {
  colors: {
    primary: '#0066eb',
    secondary: '#3b82f6',
    background: '#090b10',
    backgroundAlt: '#11141c',
    cardBg: '#11141c',
    text: '#f8fafc',
    textLight: '#8a94a3',
    border: 'rgba(255, 255, 255, 0.09)',
    error: '#f87171',
    success: '#34d399',
    warning: '#fbbf24',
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