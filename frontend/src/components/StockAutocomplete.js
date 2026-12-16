import React, { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';

const Wrapper = styled.div`
  position: relative;
  width: 100%;
`;

const StyledInput = styled.input`
  width: 100%;
  padding: 0.75rem 0.9rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 8px;
  font-size: 0.95rem;
  background-color: ${props => props.theme.colors.backgroundAlt || props.theme.colors.background};
  color: ${props => props.theme.colors.text};
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 3px rgba(0, 122, 255, 0.22);
  }
`;

const Dropdown = styled.ul`
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 250px;
  overflow-y: auto;
  background: ${props => props.theme.colors.cardBg || props.theme.colors.backgroundAlt};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: 14px;
  list-style: none;
  margin: 0;
  padding: 6px;
  z-index: 50;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.22);
`;

const OptionItem = styled.li`
  padding: 0.6rem 0.85rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  color: ${props => props.theme.colors.text};
  transition: background-color 0.15s ease, color 0.15s ease;

  &:hover {
    background-color: ${props => props.theme.colors.primary}20;
    color: ${props => props.theme.colors.primary};
  }
`;

const EmptyHint = styled.li`
  padding: 0.65rem 0.75rem;
  font-size: 0.9rem;
  color: ${props => props.theme.colors.textLight};
`;

const StockAutocomplete = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  required = false,
  strict = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = (value || '').trim().toLowerCase();
  const filtered = query
    ? options.filter(item => item.toLowerCase().startsWith(query))
    : options;

  const handleSelect = (item) => {
    onChange(item);
    setIsOpen(false);
  };

  return (
    <Wrapper ref={wrapperRef}>
      <StyledInput
        id={id}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setIsOpen(false);
          } else if (e.key === 'ArrowDown' && filtered.length > 0) {
            e.preventDefault();
            setIsOpen(true);
            handleSelect(filtered[0]);
          }
        }}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
      />
      {isOpen && (
        <Dropdown>
          {filtered.length > 0 ? (
            filtered.slice(0, 50).map((item) => (
              <OptionItem
                key={item}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
              >
                {item}
              </OptionItem>
            ))
          ) : (
            <EmptyHint>
              {strict ? 'No matching stock in list' : 'Press Enter to use custom name'}
            </EmptyHint>
          )}
        </Dropdown>
      )}
    </Wrapper>
  );
};

export default StockAutocomplete;
