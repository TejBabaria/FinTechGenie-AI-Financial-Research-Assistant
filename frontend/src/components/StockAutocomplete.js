import React, { useState, useRef, useEffect, useMemo, useId } from 'react';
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
  color: ${props => (props.$highlighted ? props.theme.colors.primary : props.theme.colors.text)};
  background-color: ${props => (props.$highlighted ? `${props.theme.colors.primary}20` : 'transparent')};
  transition: background-color 0.12s ease, color 0.12s ease;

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
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const optionRefs = useRef([]);
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = (value || '').trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    const matches = query
      ? options.filter(item => item.toLowerCase().startsWith(query))
      : options;
    return matches.slice(0, 50);
  }, [options, query]);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [query, options]);

  useEffect(() => {
    if (highlightedIndex >= 0 && optionRefs.current[highlightedIndex]) {
      optionRefs.current[highlightedIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex]);

  const handleSelect = (item) => {
    onChange(item);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(visibleOptions.length > 0 ? 0 : -1);
      } else if (visibleOptions.length > 0) {
        setHighlightedIndex(prev => (prev + 1) % visibleOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setHighlightedIndex(visibleOptions.length > 0 ? visibleOptions.length - 1 : -1);
      } else if (visibleOptions.length > 0) {
        setHighlightedIndex(prev => (prev <= 0 ? visibleOptions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (isOpen && highlightedIndex >= 0 && visibleOptions[highlightedIndex]) {
        e.preventDefault();
        handleSelect(visibleOptions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const activeDescendant =
    isOpen && highlightedIndex >= 0 && visibleOptions[highlightedIndex]
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  return (
    <Wrapper ref={wrapperRef}>
      <StyledInput
        id={id}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-activedescendant={activeDescendant}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
      />
      {isOpen && (
        <Dropdown id={listboxId} role="listbox">
          {visibleOptions.length > 0 ? (
            visibleOptions.map((item, idx) => (
              <OptionItem
                key={item}
                id={`${listboxId}-opt-${idx}`}
                ref={(el) => { optionRefs.current[idx] = el; }}
                role="option"
                aria-selected={idx === highlightedIndex}
                $highlighted={idx === highlightedIndex}
                onMouseEnter={() => setHighlightedIndex(idx)}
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
