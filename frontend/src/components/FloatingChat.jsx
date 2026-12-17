import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import { FiMessageSquare, FiX } from 'react-icons/fi';
import GeminiChat from './GeminiChat';

const FloatingButton = styled(motion.button)`
  position: fixed;
  bottom: 24px;
  right: 24px;
  width: 54px;
  height: 54px;
  border-radius: 9999px;
  border: none;
  background: linear-gradient(135deg, #0066eb, #3b82f6);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 1000;
  box-shadow: 0 8px 24px rgba(0, 102, 235, 0.45);
`;

const Drawer = styled(motion.div)`
  position: fixed;
  bottom: 90px;
  right: 24px;
  width: min(440px, calc(100vw - 32px));
  max-height: 75vh;
  overflow-y: auto;
  background: ${props => props.theme.colors.cardBg || props.theme.colors.backgroundAlt};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 16px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
  z-index: 999;
  padding: 0.75rem;
`;

const FloatingChat = () => {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (pathname === '/chat') return null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <Drawer
            role="dialog"
            aria-label="VittSaar AI Assistant"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.2 }}
          >
            <GeminiChat />
          </Drawer>
        )}
      </AnimatePresence>

      <FloatingButton
        type="button"
        onClick={() => setOpen(!open)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.95 }}
        title="AI Financial Assistant"
      >
        {open ? <FiX size={22} /> : <FiMessageSquare size={22} />}
      </FloatingButton>
    </>
  );
};

export default FloatingChat;
