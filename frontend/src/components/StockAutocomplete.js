import React, { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';

const Wrapper = styled.div`
  position: relative;
  width: 100%;
`;

const StyledInput = styled.input`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.small};
  font-size: 1rem;
  background-color: ${props => props.theme.colors.background};
  color: ${props => props.theme.colors.text};

  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
  }
`;

const Dropdown = styled.ul`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  max-height: 220px;
  overflow-y: auto;
  background: ${props => props.theme.colors.cardBg || props.theme.colors.background};
  border: 1px solid ${props => props.theme.colors.border};
  border-top: none;
  border-radius: 0 0 8px 8px;
  list-style: none;
  margin: 0;
  padding: 0;
  z-index: 50;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.15);
`;

const OptionItem = styled.li`
  padding: 0.65rem 0.75rem;
  cursor: pointer;
  font-size: 0.95rem;
  color: ${props => props.theme.colors.text};

  &:hover {
    background-color: ${props => props.theme.colors.primary}22;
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
