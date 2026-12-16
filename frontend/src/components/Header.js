import React from 'react';
import styled from 'styled-components';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiFileText, FiDatabase, FiList, FiInfo, FiRss, FiMessageSquare } from 'react-icons/fi';
import ThemeToggle from './ThemeToggle';

const HeaderContainer = styled.header`
  background-color: transparent;
  padding: 1rem 0;
  position: relative;
  z-index: 90;
`;

const HeaderContent = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding: 0 1.25rem;
  max-width: 1280px;
  margin: 0 auto;
`;

const Logo = styled(Link)`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${props => props.theme.colors.primary};
  text-decoration: none;
  display: flex;
  align-items: center;
  
  &:hover {
    text-decoration: none;
  }
`;

const Nav = styled.nav`
  position: fixed;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 0.25rem;
  padding: 0.3rem;
  border-radius: 9999px;
  background: ${props => props.theme.colors.backgroundAlt};
  border: 1px solid ${props => props.theme.colors.border};
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.14);
  max-width: calc(100vw - 24px);
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  backdrop-filter: blur(12px);
`;

const NavItem = styled(NavLink)`
  position: relative;
  display: flex;
  align-items: center;
  padding: 0.5rem 0.9rem;
  font-size: 0.88rem;
  color: ${props => props.theme.colors.textLight};
  text-decoration: none;
  border-radius: 9999px;
  transition: color 0.2s ease;
  white-space: nowrap;
  z-index: 1;
  
  svg {
    margin-right: 0.45rem;
  }
  
  &:hover {
    color: ${props => props.theme.colors.text};
    text-decoration: none;
  }
  
  &.active {
    color: ${props => props.theme.colors.primary};
    font-weight: 600;
  }
`;

const ActivePill = styled(motion.span)`
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: linear-gradient(135deg, ${props => props.theme.colors.primary}26, ${props => props.theme.colors.secondary}1a);
  border: 1px solid ${props => props.theme.colors.primary}44;
  z-index: -1;
`;

const InfoIconLink = styled(NavLink)`
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${props => props.theme.colors.textLight};
  background: ${props => props.theme.colors.backgroundAlt};
  border: 1px solid ${props => props.theme.colors.border};
  transition: all 0.2s ease;

  &:hover, &.active {
    color: ${props => props.theme.colors.primary};
    border-color: ${props => props.theme.colors.primary}55;
    background: ${props => props.theme.colors.primary}18;
  }
`;

const RightSection = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

const Header = () => {
  const { pathname } = useLocation();
  const navItems = [
    { to: '/generate-report', label: 'Generate Report', icon: <FiFileText /> },
    { to: '/index-data', label: 'Index Data', icon: <FiDatabase /> },
    { to: '/view-reports', label: 'News', icon: <FiList /> },
    { to: '/news', label: 'Stock Information', icon: <FiRss /> },
  ];

  return (
    <HeaderContainer>
      <div className="container">
        <HeaderContent>
          <Logo to="/">VittSaar</Logo>
          
          <Nav>
            {navItems.map((item) => {
              const isActive = pathname === item.to;
              return (
                <NavItem key={item.to} to={item.to}>
                  {isActive && (
                    <ActivePill
                      layoutId="activeNavPill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  {item.icon}
                  {item.label}
                </NavItem>
              );
            })}
          </Nav>
          
          <RightSection>
            <ThemeToggle />
            <InfoIconLink to="/about" title="About VittSaar">
              <FiInfo size={17} />
            </InfoIconLink>
          </RightSection>
        </HeaderContent>
      </div>
    </HeaderContainer>
  );
};

export default Header;