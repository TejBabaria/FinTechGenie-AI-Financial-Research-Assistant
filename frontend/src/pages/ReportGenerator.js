import React, { useState, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { generateReport, getReports, deleteReport, resolveCompany, generateReportSummary } from '../services/api';
import axios from 'axios';
import { FiFileText, FiLoader, FiAlertCircle, FiDownload, FiClock, FiTrash2, FiEye, FiZap, FiRefreshCw } from 'react-icons/fi';
import Card from '../components/Card';
import Button from '../components/Button';
import ReactMarkdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import StockAutocomplete from '../components/StockAutocomplete';
import { GLOBAL_AND_INDIAN_COMPANIES } from '../data/indianStocks';

const PageContainer = styled.div`
  padding: 2rem 0 4rem;
`;

const HeaderRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: 1.75rem;
  flex-wrap: wrap;
  gap: 1rem;
`;

const PageTitle = styled.h1`
  margin-bottom: 0.25rem;
  font-size: 1.85rem;
  font-weight: 700;
  letter-spacing: -0.02em;
`;

const PageSubtitle = styled.p`
  margin: 0;
  color: ${props => props.theme.colors.textLight};
  font-size: 0.95rem;
`;

const WorkspaceGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;

  @media (max-width: 960px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const FormCard = styled(Card)`
  min-width: 0;
  width: 100%;
  padding: 1.75rem;
  border-radius: 16px;
  border: 1px solid ${props => props.theme.colors.border};
`;

const HistoryCard = styled(Card)`
  min-width: 0;
  width: 100%;
  max-height: 580px;
  overflow-y: auto;
  padding: 1.5rem;
  border-radius: 16px;
  border: 1px solid ${props => props.theme.colors.border};
`;

const FormRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

const SectionChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.85rem;
  border-radius: 9999px;
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  border: 1px solid ${props => (props.active ? props.theme.colors.primary : props.theme.colors.border)};
  background: ${props => (props.active ? `${props.theme.colors.primary}20` : 'transparent')};
  color: ${props => (props.active ? props.theme.colors.primary : props.theme.colors.textLight)};

  &:hover {
    border-color: ${props => props.theme.colors.primary};
    color: ${props => props.theme.colors.primary};
  }
`;

const FormGroup = styled.div`
  margin-bottom: 1.5rem;
`;

const Label = styled.label`
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
`;

const Input = styled.input`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.medium};
  font-size: 1rem;
  transition: ${props => props.theme.transitions.default};
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 2px ${props => props.theme.colors.primary}33;
  }
`;

const TextArea = styled.textarea`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.medium};
  font-size: 1rem;
  min-height: 150px;
  resize: vertical;
  transition: ${props => props.theme.transitions.default};
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 2px ${props => props.theme.colors.primary}33;
  }
`;

const Select = styled.select`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.medium};
  font-size: 1rem;
  background-color: white;
  transition: ${props => props.theme.transitions.default};
  
  &:focus {
    outline: none;
    border-color: ${props => props.theme.colors.primary};
    box-shadow: 0 0 0 2px ${props => props.theme.colors.primary}33;
  }
`;

const CheckboxContainer = styled.div`
  display: flex;
  align-items: center;
  margin-bottom: 1rem;
`;

const Checkbox = styled.input`
  margin-right: 0.5rem;
`;

const ButtonContainer = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: 2rem;
`;

const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem;
`;

const LoadingSpinner = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  color: ${props => props.theme.colors.primary};
  animation: spin 1.5s linear infinite;
  margin-bottom: 1rem;
  
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
`;

const ErrorMessage = styled.div`
  background-color: ${props => props.theme.colors.error}22;
  color: ${props => props.theme.colors.error};
  padding: 1rem;
  border-radius: ${props => props.theme.borderRadius.medium};
  margin-bottom: 1.5rem;
  display: flex;
  align-items: center;
  
  svg {
    margin-right: 0.5rem;
    flex-shrink: 0;
  }
`;

const ReportCard = styled(Card)`
  min-width: 0;
  width: 100%;
  padding: 2rem;
  border-radius: 16px;
  border: 1px solid ${props => props.theme.colors.border};
`;

const ReportViewerGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;

  @media (max-width: 960px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const SummaryCard = styled(Card)`
  min-width: 0;
  width: 100%;
  padding: 1.5rem;
  border-radius: 16px;
  border: 1px solid ${props => props.theme.colors.border};
  position: sticky;
  top: 84px;

  @media (max-width: 960px) {
    position: static;
    order: -1;
  }
`;

const SummaryBullet = styled.li`
  margin-bottom: 0.85rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid ${props => props.theme.colors.border};
  font-size: 0.9rem;
  line-height: 1.55;

  &:last-child {
    margin-bottom: 0;
    padding-bottom: 0;
    border-bottom: none;
  }
`;

const ReportHeader = styled.div`
  margin-bottom: 2rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid ${props => props.theme.colors.border};
`;

const ReportTitle = styled.h2`
  margin-bottom: 0.5rem;
`;

const ReportType = styled.div`
  color: ${props => props.theme.colors.textLight};
  font-size: 0.9rem;
  margin-bottom: 1rem;
`;

const ReportContent = styled.div`
  line-height: 1.7;
  
  h1, h2, h3, h4, h5, h6 {
    margin-top: 2rem;
    margin-bottom: 1rem;
  }
  
  p {
    margin-bottom: 1rem;
  }
  
  ul, ol {
    margin-bottom: 1rem;
    padding-left: 1.5rem;
  }
  
  blockquote {
    border-left: 4px solid ${props => props.theme.colors.border};
    padding-left: 1rem;
    margin-left: 0;
    color: ${props => props.theme.colors.textLight};
  }
  
  code {
    background-color: ${props => props.theme.colors.border};
    padding: 0.2rem 0.4rem;
    border-radius: ${props => props.theme.borderRadius.small};
    font-family: monospace;
  }
  
  pre {
    background-color: ${props => props.theme.colors.backgroundAlt};
    padding: 1rem;
    border-radius: ${props => props.theme.borderRadius.medium};
    overflow-x: auto;
    margin-bottom: 1rem;
    
    code {
      background-color: transparent;
      padding: 0;
    }
  }
`;

const SourcesSection = styled.div`
  margin-top: 3rem;
  padding-top: 1.5rem;
  border-top: 1px solid ${props => props.theme.colors.border};
`;

const SourcesList = styled.ul`
  list-style: none;
  padding: 0;
`;

const SourceItem = styled.li`
  padding: 0.75rem;
  border-bottom: 1px solid ${props => props.theme.colors.border};
  display: flex;
  justify-content: space-between;
  align-items: center;
  
  &:last-child {
    border-bottom: none;
  }
`;

const SourceScore = styled.span`
  background-color: ${props => props.theme.colors.primary}22;
  color: ${props => props.theme.colors.primary};
  padding: 0.25rem 0.5rem;
  border-radius: ${props => props.theme.borderRadius.small};
  font-size: 0.85rem;
  font-weight: 500;
`;

const APPROVED_SECTIONS = [
  { id: 'executive_summary', label: 'Executive Summary' },
  { id: 'business_overview', label: 'Business Overview' },
  { id: 'financial_performance', label: 'Financial Performance' },
  { id: 'valuation', label: 'Valuation' },
  { id: 'recent_developments', label: 'Recent Developments' },
  { id: 'competitive_position', label: 'Competitive Position' },
  { id: 'risks', label: 'Risks' },
  { id: 'outlook', label: 'Outlook' },
  { id: 'sources', label: 'Sources' },
];

const DEFAULT_SECTIONS_BY_TYPE = {
  general: ['executive_summary', 'business_overview', 'financial_performance', 'recent_developments', 'risks', 'outlook'],
  equity: ['executive_summary', 'financial_performance', 'recent_developments', 'competitive_position', 'risks', 'outlook'],
  venture_capital: ['executive_summary', 'business_overview', 'recent_developments', 'competitive_position', 'risks', 'outlook'],
  investment_banking: ['executive_summary', 'financial_performance', 'recent_developments', 'competitive_position', 'risks'],
  market_analysis: ['executive_summary', 'business_overview', 'recent_developments', 'competitive_position', 'outlook'],
};

const ReportGenerator = () => {
  const [companyName, setCompanyName] = useState('');
  const [focusId, setFocusId] = useState('overall');
  const [focusOptions, setFocusOptions] = useState([
    { id: 'overall', label: 'Overall Company Analysis' },
  ]);
  const [companyProfile, setCompanyProfile] = useState(null);
  const [resolvingCompany, setResolvingCompany] = useState(false);
  const [activeQuery, setActiveQuery] = useState('');
  const [reportType, setReportType] = useState('general');
  const structured = true;
  const [selectedSections, setSelectedSections] = useState(DEFAULT_SECTIONS_BY_TYPE.general);
  const [sectionsError, setSectionsError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const summaryRequestedRef = useRef(new Set());
  const lastScrolledReportIdRef = useRef(null);

  const toSectionSlug = (name) =>
    String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const data = await getReports();
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load report history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    try {
      if (report) {
        localStorage.setItem('vittsaar_active_report', JSON.stringify(report));
      } else {
        localStorage.removeItem('vittsaar_active_report');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [report]);

  const requestSummaryForReport = async (targetReport, retry = false) => {
    if (!targetReport?.id) return;
    setSummaryLoading(true);
    try {
      const res = await generateReportSummary(targetReport.id, retry);
      setReport(prev => (prev && prev.id === targetReport.id ? {
        ...prev,
        summary: res.summary,
        summary_status: res.summary_status,
        summary_error: res.summary_error,
      } : prev));
      setHistory(prev => prev.map(item => (item.id === targetReport.id ? {
        ...item,
        summary: res.summary,
        summary_status: res.summary_status,
        summary_error: res.summary_error,
      } : item)));
    } catch (err) {
      setReport(prev => (prev && prev.id === targetReport.id ? {
        ...prev,
        summary_status: 'failed',
        summary_error: err.response?.data?.detail || 'Failed to generate Quick Summary.',
      } : prev));
    } finally {
      setSummaryLoading(false);
    }
  };

  useEffect(() => {
    const rid = report?.id || (report ? 'active' : null);
    if (!rid) {
      lastScrolledReportIdRef.current = null;
      return;
    }
    if (lastScrolledReportIdRef.current !== rid) {
      lastScrolledReportIdRef.current = rid;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [report?.id]);

  useEffect(() => {
    if (!report?.id) return;
    const hasSavedSummary = Array.isArray(report.summary) && report.summary.length > 0;
    if (hasSavedSummary || report.summary_status === 'ready' || report.summary_status === 'failed') {
      return;
    }
    if (summaryRequestedRef.current.has(report.id)) return;
    summaryRequestedRef.current.add(report.id);
    requestSummaryForReport(report, false);
  }, [report]);

  const stripDuplicateHeading = (section, body) => {
    const raw = String(body || '');
    const escSec = String(section || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return raw
      .replace(new RegExp(`^\\s*(?:#{1,6}\\s*|\\*\\*)?${escSec}(?:\\*\\*)?\\s*(?:\\n+|$)`, 'i'), '')
      .trimStart();
  };

  const handleDownloadDoc = () => {
    if (!report) return;
    const esc = (s) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const title = esc(report.query || 'Financial_Report');
    const rType = esc((report.report_type || 'general').replace(/_/g, ' '));
    const genDate = esc(report.as_of_date || (report.created_at ? report.created_at.slice(0, 10) : ''));

    let bodyHtml = `<h1>${title}</h1><p><strong>Report Type:</strong> ${rType}${genDate ? ` | <strong>Date:</strong> ${genDate}` : ''}</p><hr/>`;
    if (report.content && typeof report.content === 'object') {
      Object.entries(report.content).forEach(([sec, text]) => {
        const cleanText = stripDuplicateHeading(sec, text);
        const lines = cleanText.split('\n');
        let secHtml = '';
        let inList = false;
        for (const line of lines) {
          const trimmed = line.trim();
          const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
          if (bulletMatch) {
            if (!inList) { secHtml += '<ul>'; inList = true; }
            const item = esc(bulletMatch[1]).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            secHtml += `<li>${item}</li>`;
          } else {
            if (inList) { secHtml += '</ul>'; inList = false; }
            if (trimmed) {
              secHtml += `<p>${esc(trimmed).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</p>`;
            }
          }
        }
        if (inList) secHtml += '</ul>';
        bodyHtml += `<h2>${esc(sec)}</h2>${secHtml}`;
      });
    } else {
      bodyHtml += `<p>${esc(report.content || '').replace(/\n/g, '<br/>')}</p>`;
    }

    if (Array.isArray(report.sources) && report.sources.length > 0) {
      bodyHtml += '<h2>Sources</h2><ul>';
      report.sources.forEach((s) => {
        const sTitle = esc(s.title || s.source || 'Source');
        const sUrl = s.url ? ` — <a href="${esc(s.url)}">${esc(s.url)}</a>` : '';
        const sDate = s.date ? ` (${esc(s.date)})` : '';
        bodyHtml += `<li>${sTitle}${sDate}${sUrl}</li>`;
      });
      bodyHtml += '</ul>';
    }

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:Calibri,Arial,sans-serif;line-height:1.5;">${bodyHtml}</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(report.query || 'Financial_Report').replace(/[^a-z0-9]/gi, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    if (!report) return;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 48;
    const pageWidth = doc.internal.pageSize.getWidth() - margin * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 56;

    const addWrappedText = (text, fontSize, isBold = false, gap = 16) => {
      doc.setFont('helvetica', isBold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      const lines = doc.splitTextToSize(String(text || ''), pageWidth);
      for (const line of lines) {
        if (y > pageHeight - margin) {
          doc.addPage();
          y = margin;
        }
        doc.text(line, margin, y);
        y += fontSize * 1.4;
      }
      y += gap;
    };

    const title = report.query || activeQuery || 'Financial Research Report';
    addWrappedText(title, 18, true, 8);
    const asOf = report.as_of_date ? ` • As of: ${report.as_of_date}` : '';
    addWrappedText(`Report Type: ${(report.report_type || reportType).toUpperCase()}${asOf}`, 10, false, 20);

    if (typeof report.content === 'object' && report.content !== null) {
      for (const [section, body] of Object.entries(report.content)) {
        addWrappedText(section, 13, true, 6);
        const cleanBody = stripDuplicateHeading(section, body)
          .replace(/₹/g, 'Rs. ')
          .replace(/^\s*[-*]\s+/gm, '• ')
          .replace(/[#*_`]/g, '');
        addWrappedText(cleanBody, 10.5, false, 14);
      }
    } else {
      addWrappedText(String(report.content || '').replace(/₹/g, 'Rs. ').replace(/[#*_`]/g, ''), 10.5, false, 14);
    }

    if (report.sources && report.sources.length > 0) {
      addWrappedText('Sources & Citations', 13, true, 6);
      for (const src of report.sources) {
        const line = [src.title || src.source, src.source, src.date, src.url].filter(Boolean).join(' — ');
        addWrappedText(`• ${line}`, 9.5, false, 4);
      }
    }

    const safeName = title.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
    doc.save(`${safeName || 'VittSaar_Report'}.pdf`);
  };
  
  useEffect(() => {
    const clean = companyName.trim();
    setFocusId('overall');
    setCompanyProfile(null);
    setFocusOptions([{ id: 'overall', label: 'Overall Company Analysis' }]);

    if (!clean) {
      setResolvingCompany(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setResolvingCompany(true);
      try {
        const res = await resolveCompany(clean);
        if (cancelled) return;
        setCompanyProfile(res);
        if (res.focus_options && res.focus_options.length > 0) {
          setFocusOptions(res.focus_options);
        }
      } catch {
        if (!cancelled) {
          setCompanyProfile(null);
        }
      } finally {
        if (!cancelled) setResolvingCompany(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      setResolvingCompany(false);
      clearTimeout(timer);
    };
  }, [companyName]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanCompany = companyName.trim();
    if (!cleanCompany) {
      setError('Please enter a valid company name.');
      return;
    }
    if (companyProfile && !companyProfile.has_evidence) {
      setError(companyProfile.message || 'Could not resolve company profile or find supporting evidence.');
      return;
    }

    const selectedOpt = focusOptions.find(o => o.id === focusId) || focusOptions[0];
    const displayQuery = selectedOpt && selectedOpt.id !== 'overall'
      ? `${companyProfile?.company_name || cleanCompany} - ${selectedOpt.label}`
      : (companyProfile?.company_name || cleanCompany);
    setActiveQuery(displayQuery);
    setError('');
    setSectionsError('');

    let sections = null;
    if (structured) {
      const selectedSet = new Set(selectedSections);
      sections = APPROVED_SECTIONS.map(s => s.id).filter(id => selectedSet.has(id));
      if (sections.length === 0) {
        setSectionsError('Please select at least one approved report section.');
        return;
      }
    }

    setLoading(true);
    setReport(null);
    
    try {
      // Make API request with validated company and focus
      try {
        const reportData = await generateReport({
          company_name: cleanCompany,
          focus: focusId,
          report_type: reportType,
          structured,
          sections,
          use_pinecone: true
        });
        
        setReport(reportData);
        loadHistory();
      } catch (apiError) {
        // Check for specific error status codes
        if (apiError.response) {
          if (apiError.response.status === 404) {
            throw new Error('Report generation endpoint not found. Please check API configuration.');
          } else if (apiError.response.status === 422) {
            throw new Error(apiError.response.data?.detail || 'Invalid request parameters. Please check your inputs.');
          } else {
            throw new Error(apiError.response.data.detail || 'Server error occurred.');
          }
        } else {
          throw apiError;
        }
      }
    } catch (err) {
      console.error('Error generating report:', err);
      setError(err.message || 'Failed to generate report. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
  const renderReportContent = () => {
    if (!report) return null;
    const isStructured = typeof report.content === 'object' && report.content !== null;
    
    if (isStructured) {
      return Object.entries(report.content).map(([section, content]) => (
        <div key={section} id={`section-${toSectionSlug(section)}`} style={{ scrollMarginTop: '90px' }}>
          <h2>{section}</h2>
          <ReactMarkdown>{stripDuplicateHeading(section, content)}</ReactMarkdown>
        </div>
      ));
    } else {
      return <ReactMarkdown>{report.content}</ReactMarkdown>;
    }
  };
  
  return (
    <PageContainer>
      <div className="container">
        <HeaderRow>
          <div>
            <PageTitle>Generate Financial Report</PageTitle>
            <PageSubtitle>AI-powered equity &amp; market research grounded in your indexed documents</PageSubtitle>
          </div>
        </HeaderRow>

        {!report && !loading && (
          <WorkspaceGrid>
            <FormCard>
              {error && (
                <ErrorMessage>
                  <FiAlertCircle />
                  {error}
                </ErrorMessage>
              )}

              <form onSubmit={handleSubmit}>
                <FormRow>
                  <FormGroup>
                    <Label htmlFor="companyName">Company Name *</Label>
                    <StockAutocomplete
                      id="companyName"
                      value={companyName}
                      onChange={setCompanyName}
                      options={GLOBAL_AND_INDIAN_COMPANIES}
                      placeholder="e.g., Jio Financial Services Limited, Tata Motors"
                      required
                      strict={false}
                    />
                    {resolvingCompany && (
                      <div style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '0.35rem' }}>
                        Resolving company profile...
                      </div>
                    )}
                    {!resolvingCompany && companyProfile && (
                      <div style={{
                        fontSize: '0.8rem',
                        marginTop: '0.35rem',
                        color: companyProfile.has_evidence ? '#60A5FA' : '#F87171'
                      }}>
                        {companyProfile.resolved
                          ? `Verified: ${companyProfile.company_name}${companyProfile.industry ? ` • ${companyProfile.industry}` : ''}`
                          : companyProfile.message}
                      </div>
                    )}
                  </FormGroup>

                  <FormGroup>
                    <Label htmlFor="focusArea">Analysis Focus</Label>
                    <Select
                      id="focusArea"
                      value={focusId}
                      onChange={(e) => setFocusId(e.target.value)}
                      disabled={resolvingCompany || !companyProfile || !companyProfile.has_evidence}
                    >
                      {focusOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>
                </FormRow>

                <FormGroup>
                  <Label htmlFor="reportType">Report Type</Label>
                  <Select
                    id="reportType"
                    value={reportType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setReportType(nextType);
                      setSelectedSections(DEFAULT_SECTIONS_BY_TYPE[nextType] || DEFAULT_SECTIONS_BY_TYPE.general);
                      setSectionsError('');
                    }}
                  >
                    <option value="general">General Financial Analysis</option>
                    <option value="equity">Equity Research</option>
                    <option value="venture_capital">Venture Capital</option>
                    <option value="investment_banking">Investment Banking</option>
                    <option value="market_analysis">Market Analysis</option>
                  </Select>
                </FormGroup>

                {structured && (
                  <FormGroup>
                    <Label>Report Sections</Label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      {APPROVED_SECTIONS.map((sec) => {
                        const active = selectedSections.includes(sec.id);
                        return (
                          <SectionChip
                            key={sec.id}
                            type="button"
                            active={active}
                            onClick={() => {
                              setSectionsError('');
                              if (active) {
                                setSelectedSections(selectedSections.filter(id => id !== sec.id));
                              } else {
                                setSelectedSections([...selectedSections, sec.id]);
                              }
                            }}
                          >
                            {active ? '✓' : '+'} {sec.label}
                          </SectionChip>
                        );
                      })}
                    </div>
                    {sectionsError && (
                      <div style={{ color: '#F87171', fontSize: '0.85rem', marginTop: '0.35rem' }}>
                        {sectionsError}
                      </div>
                    )}
                  </FormGroup>
                )}

                <ButtonContainer>
                  <Button type="submit" disabled={loading}>
                    Generate Report
                  </Button>
                </ButtonContainer>
              </form>
            </FormCard>

            <HistoryCard>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Recent Reports</h3>
                <span style={{ fontSize: '0.8rem', opacity: 0.7 }}>{history.length} saved</span>
              </div>
              {historyLoading ? (
                <p style={{ opacity: 0.7, fontSize: '0.9rem' }}>Loading history...</p>
              ) : history.length === 0 ? (
                <p style={{ opacity: 0.7, fontSize: '0.9rem' }}>No reports generated yet. Your saved reports will appear here.</p>
              ) : (
                <SourcesList>
                  {history.map((item) => (
                    <SourceItem
                      key={item.id}
                      style={{ cursor: 'pointer', gap: '0.75rem', width: '100%', minWidth: 0 }}
                      onClick={() => {
                        setReport(item);
                        setActiveQuery(item.query);
                        setReportType(item.report_type || 'general');
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                        <strong style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.query}
                        </strong>
                        <div style={{ fontSize: '0.78rem', opacity: 0.7 }}>
                          {(item.report_type || 'general').replace('_', ' ').toUpperCase()} • {new Date(item.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0, alignItems: 'center' }}>
                        <button
                          type="button"
                          title="View Report"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.35rem 0.65rem',
                            borderRadius: '8px',
                            border: '1px solid rgba(59, 130, 246, 0.35)',
                            background: 'rgba(59, 130, 246, 0.12)',
                            color: '#60A5FA',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: 'pointer'
                          }}
                        >
                          <FiEye size={13} /> View
                        </button>
                        <button
                          type="button"
                          title="Delete Report"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            border: '1px solid rgba(248, 113, 113, 0.25)',
                            background: 'rgba(248, 113, 113, 0.08)',
                            color: '#F87171',
                            cursor: 'pointer'
                          }}
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await deleteReport(item.id);
                              setHistory(prev => prev.filter(r => r.id !== item.id));
                              if (report?.id === item.id) setReport(null);
                            } catch (err) {
                              console.error('Failed to delete report:', err);
                              setError('Failed to delete report. Please try again.');
                            }
                          }}
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    </SourceItem>
                  ))}
                </SourcesList>
              )}
            </HistoryCard>
          </WorkspaceGrid>
        )}
        
        {loading && (
          <Card>
            <LoadingContainer>
              <LoadingSpinner>
                <FiLoader />
              </LoadingSpinner>
              <p>Generating your financial report...</p>
            </LoadingContainer>
          </Card>
        )}
        
        {report && (
          <ReportViewerGrid>
            <ReportCard>
              <ReportHeader>
                <ReportTitle>{report.query || activeQuery}</ReportTitle>
                <ReportType>
                  Report Type: {(report.report_type || reportType).replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  {report.as_of_date ? ` • As of ${report.as_of_date}` : ''}
                </ReportType>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                  <Button type="button" onClick={handleDownloadPdf} size="small">
                    <FiDownload style={{ marginRight: '0.4rem' }} />
                    Download PDF
                  </Button>
                  <Button type="button" onClick={handleDownloadDoc} variant="outline" size="small">
                    <FiDownload style={{ marginRight: '0.4rem' }} />
                    Download DOC
                  </Button>
                  <Button type="button" onClick={() => setReport(null)} variant="outline" size="small">
                    Generate New Report
                  </Button>
                </div>
              </ReportHeader>
              
              <ReportContent>
                {renderReportContent()}
              </ReportContent>
              
              {report.sources && report.sources.length > 0 && (
                <SourcesSection>
                  <h3>Sources &amp; Citations</h3>
                  <SourcesList>
                    {report.sources.map((source, index) => {
                      const cleanSrc = (val) =>
                        String(val || '').replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_/i, '');
                      const displayTitle = cleanSrc(source.title || source.source);
                      const displaySource = cleanSrc(source.source);
                      return (
                      <SourceItem key={source.id || index} style={{ alignItems: 'center', gap: '1rem' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ wordBreak: 'break-word' }}>{displayTitle}</strong>
                          <div style={{ fontSize: '0.85rem', opacity: 0.75, marginTop: '0.2rem' }}>
                            {displaySource !== displayTitle ? displaySource : 'Uploaded Document'}
                            {source.date ? ` • ${source.date}` : ''}
                            {source.url && (
                              <>
                                {' • '}
                                <a href={source.url} target="_blank" rel="noopener noreferrer">
                                  Open link
                                </a>
                              </>
                            )}
                          </div>
                        </div>
                        <SourceScore style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                          {source.source_type === 'indexed' && typeof source.relevance_score === 'number'
                            ? `Relevance: ${Math.round(source.relevance_score * 100)}%`
                            : source.source_type === 'live_market'
                            ? 'Live Market'
                            : 'Live News'}
                        </SourceScore>
                      </SourceItem>
                      );
                    })}
                  </SourcesList>
                </SourcesSection>
              )}
            </ReportCard>

            <SummaryCard aria-label="Quick Summary">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <FiZap size={17} color="#3B82F6" />
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Quick Summary</h3>
              </div>
              {summaryLoading || report.summary_status === 'generating' || (report.summary_status === 'pending' && !report.summary) ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: 0.8, fontSize: '0.9rem' }}>
                  <FiLoader style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Summarizing completed report...</span>
                </div>
              ) : report.summary_status === 'failed' ? (
                <div style={{ fontSize: '0.88rem' }}>
                  <p style={{ color: '#F87171', marginBottom: '0.75rem' }}>
                    {report.summary_error || 'Quick Summary could not be generated.'}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="small"
                    onClick={() => requestSummaryForReport(report, true)}
                  >
                    <FiRefreshCw style={{ marginRight: '0.4rem' }} />
                    Retry Summary
                  </Button>
                </div>
              ) : Array.isArray(report.summary) && report.summary.length > 0 ? (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {report.summary.map((item, idx) => (
                    <SummaryBullet key={idx}>
                      {item.title && <strong style={{ display: 'block', marginBottom: '0.2rem' }}>{item.title}</strong>}
                      <span>{item.detail}</span>
                      {item.section && (
                        <div style={{ marginTop: '0.25rem' }}>
                          <a
                            href={`#section-${toSectionSlug(item.section)}`}
                            style={{ fontSize: '0.78rem', fontWeight: 500 }}
                          >
                            Jump to {item.section} →
                          </a>
                        </div>
                      )}
                    </SummaryBullet>
                  ))}
                </ul>
              ) : (
                <p style={{ opacity: 0.7, fontSize: '0.88rem', margin: 0 }}>No summary available.</p>
              )}
            </SummaryCard>
          </ReportViewerGrid>
        )}
      </div>
    </PageContainer>
  );
};

export default ReportGenerator;