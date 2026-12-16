import { createGlobalStyle } from 'styled-components';

const GlobalStyle = createGlobalStyle`
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  
  body {
    font-family: 'DM Sans', 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: ${props => props.theme.colors.background};
    background-image:
      radial-gradient(420px circle at var(--mouse-x, 50%) var(--mouse-y, -200px), rgba(0, 102, 235, 0.09), transparent 70%),
      radial-gradient(ellipse 70% 45% at 50% -10%, rgba(0, 102, 235, 0.07), transparent 65%),
      linear-gradient(to right, rgba(148, 163, 184, 0.045) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(148, 163, 184, 0.045) 1px, transparent 1px);
    background-size: 100% 100%, 100% 100%, 44px 44px, 44px 44px;
    background-attachment: fixed;
    color: ${props => props.theme.colors.text};
    transition: background-color 0.3s ease, color 0.3s ease;
  }
  
  a {
    color: ${props => props.theme.colors.primary};
    text-decoration: none;
    
    &:hover {
      text-decoration: underline;
    }
  }
  
  h1, h2, h3, h4, h5, h6 {
    color: ${props => props.theme.colors.text};
    margin-bottom: 1rem;
  }
  
  p {
    margin-bottom: 1rem;
    text-wrap: pretty;
  }

  input, select, textarea {
    background-color: ${props => props.theme.colors.inputBg || props.theme.colors.backgroundAlt} !important;
    color: ${props => props.theme.colors.text} !important;
    border-color: ${props => props.theme.colors.border};
  }

  input::placeholder, textarea::placeholder {
    color: ${props => props.theme.colors.textMuted || props.theme.colors.textLight};
  }
  
  .container {
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 1rem;
  }
  
  main {
    min-height: calc(100vh - 140px);
  }
  
  /* Smooth transitions when switching themes */
  button, a, input, textarea, select, div, section, article, header, footer, nav {
    transition: background-color 0.3s ease, color 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
  }
`;

export default GlobalStyle;