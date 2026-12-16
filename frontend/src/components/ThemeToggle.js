import React, { useContext } from 'react';
import styled from 'styled-components';
import { FiSun, FiMoon } from 'react-icons/fi';
import { ThemeContext } from '../context/ThemeContext';

const PillContainer = styled.div`
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9999px;
  background: ${props => props.theme.colors.backgroundAlt};
  border: 1px solid ${props => props.theme.colors.border};
  gap: 2px;
`;

const ModeButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 28px;
  border-radius: 9999px;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  background: ${props => props.active ? `${props.theme.colors.primary}22` : 'transparent'};
  color: ${props => props.active ? props.theme.colors.primary : props.theme.colors.textLight};

  &:hover {
    color: ${props => props.theme.colors.primary};
  }
`;

const ThemeToggle = () => {
  const { isDarkMode, toggleTheme } = useContext(ThemeContext);

  return (
    <PillContainer role="group" aria-label="Theme toggle">
      <ModeButton
        type="button"
        active={!isDarkMode}
        onClick={() => isDarkMode && toggleTheme()}
        title="Light Mode"
      >
        <FiSun size={15} />
      </ModeButton>
      <ModeButton
        type="button"
        active={isDarkMode}
        onClick={() => !isDarkMode && toggleTheme()}
        title="Dark Mode"
      >
        <FiMoon size={15} />
      </ModeButton>
    </PillContainer>
  );
};

export default ThemeToggle;
