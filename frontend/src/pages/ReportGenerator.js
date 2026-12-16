import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { generateReport, getReports, deleteReport } from '../services/api';
import axios from 'axios';
import { FiFileText, FiLoader, FiAlertCircle, FiDownload, FiClock } from 'react-icons/fi';
import Card from '../components/Card';
import Button from '../components/Button';
import ReactMarkdown from 'react-markdown';
import StockAutocomplete from '../components/StockAutocomplete';
import { GLOBAL_AND_INDIAN_COMPANIES } from '../data/indianStocks';

const PageContainer = styled.div`
  padding: 3rem 0;
`;

const PageTitle = styled.h1`
  text-align: center;
  margin-bottom: 2rem;
`;

const FormCard = styled(Card)`
  max-width: 800px;
  margin: 0 auto 2rem;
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
  max-width: 800px;
  margin: 0 auto;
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
    background-color: #f6f8fa;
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

const DEFAULT_SECTIONS = [
  'Executive Summary',
  'Market Overview',
  'Key Trends',
  'Financial Metrics',
  'Risk Analysis',
  'Recommendations',
];

const ReportGenerator = () => {
  const [companyName, setCompanyName] = useState('');
  const [focusArea, setFocusArea] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [reportType, setReportType] = useState('general');
  const [structured, setStructured] = useState(true);
  const [selectedSections, setSelectedSections] = useState(DEFAULT_SECTIONS);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customSections, setCustomSections] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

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

  const handleDownloadPdf = () => {
    window.print();
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    const combinedQuery = focusArea.trim()
      ? `${companyName.trim()} - ${focusArea.trim()}`
      : companyName.trim();
    setActiveQuery(combinedQuery);
    setLoading(true);
    setError('');
    setReport(null);
    
    try {
      // Combine checked default sections and any custom sections
      let sections = null;
      if (structured) {
        const extra = showCustomInput && customSections.trim()
          ? customSections.split(',').map(s => s.trim()).filter(Boolean)
          : [];
        sections = [...selectedSections, ...extra];
      }
      
      // Make API request with better error handling
      try {
        const reportData = await generateReport({
          query: combinedQuery,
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
            throw new Error('Invalid request parameters. Please check your inputs.');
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
        <div key={section}>
          <h2>{section}</h2>
          <ReactMarkdown>{content}</ReactMarkdown>
        </div>
      ));
    } else {
      return <ReactMarkdown>{report.content}</ReactMarkdown>;
    }
  };
  
  return (
    <PageContainer>
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <PageTitle style={{ marginBottom: 0 }}>Generate Financial Report</PageTitle>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!showHistory) loadHistory();
              setShowHistory(!showHistory);
            }}
          >
            <FiClock style={{ marginRight: '0.5rem' }} />
            {showHistory ? 'Hide Report History' : `Report History (${history.length})`}
          </Button>
        </div>

        {showHistory && (
          <FormCard style={{ marginBottom: '2rem' }}>
            <h3 style={{ marginBottom: '1rem' }}>Recently Generated Reports</h3>
            {historyLoading ? (
              <p>Loading history...</p>
            ) : history.length === 0 ? (
              <p style={{ opacity: 0.7 }}>No reports generated yet. Generate your first report below.</p>
            ) : (
              <SourcesList>
                {history.map((item) => (
                  <SourceItem key={item.id} style={{ cursor: 'pointer' }} onClick={() => {
                    setReport(item);
                    setActiveQuery(item.query);
                    setReportType(item.report_type || 'general');
                    setShowHistory(false);
                  }}>
                    <div>
                      <strong>{item.query}</strong>
                      <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>
                        {(item.report_type || 'general').replace('_', ' ').toUpperCase()} • {new Date(item.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button type="button" variant="outline" size="small">
                        View Report
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="small"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            await deleteReport(item.id);
                            setHistory(prev => prev.filter(r => r.id !== item.id));
                            if (report?.id === item.id) setReport(null);
                          } catch (err) {
                            console.error('Failed to delete report:', err);
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </SourceItem>
                ))}
              </SourcesList>
            )}
          </FormCard>
        )}
        
        {!report && (
          <FormCard>
            {error && (
              <ErrorMessage>
                <FiAlertCircle />
                {error}
              </ErrorMessage>
            )}
            
            <form onSubmit={handleSubmit}>
              <FormGroup>
                <Label htmlFor="companyName">Company Name *</Label>
                <StockAutocomplete
                  id="companyName"
                  value={companyName}
                  onChange={setCompanyName}
                  options={GLOBAL_AND_INDIAN_COMPANIES}
                  placeholder="Start typing a company (e.g., Tata Motors, Apple, Bajaj Finance)"
                  required
                  strict={false}
                />
              </FormGroup>

              <FormGroup>
                <Label htmlFor="focusArea">Focus Area / Sector (Optional)</Label>
                <Input
                  id="focusArea"
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  placeholder="E.g., EV transition, Q3 margins, digital lending strategy"
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="reportType">Report Type</Label>
                <Select
                  id="reportType"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                >
                  <option value="general">General Financial Analysis</option>
                  <option value="equity">Equity Research</option>
                  <option value="venture_capital">Venture Capital</option>
                  <option value="investment_banking">Investment Banking</option>
                  <option value="market_analysis">Market Analysis</option>
                </Select>
              </FormGroup>
              
              <CheckboxContainer>
                <Checkbox
                  type="checkbox"
                  id="structured"
                  checked={structured}
                  onChange={(e) => setStructured(e.target.checked)}
                />
                <Label htmlFor="structured" style={{ display: 'inline', marginBottom: 0 }}>
                  Generate structured report with sections
                </Label>
              </CheckboxContainer>
              
              {structured && (
                <FormGroup>
                  <Label>Report Sections</Label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    {DEFAULT_SECTIONS.map((sec) => (
                      <CheckboxContainer key={sec} style={{ marginBottom: 0 }}>
                        <Checkbox
                          type="checkbox"
                          id={`sec-${sec}`}
                          checked={selectedSections.includes(sec)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedSections([...selectedSections, sec]);
                            } else {
                              setSelectedSections(selectedSections.filter(s => s !== sec));
                            }
                          }}
                        />
                        <Label htmlFor={`sec-${sec}`} style={{ display: 'inline', marginBottom: 0, fontWeight: 400 }}>
                          {sec}
                        </Label>
                      </CheckboxContainer>
                    ))}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="small"
                    onClick={() => setShowCustomInput(!showCustomInput)}
                  >
                    {showCustomInput ? '− Hide Custom Section' : '+ Custom Section'}
                  </Button>
                  {showCustomInput && (
                    <Input
                      id="customSections"
                      style={{ marginTop: '0.75rem' }}
                      value={customSections}
                      onChange={(e) => setCustomSections(e.target.value)}
                      placeholder="E.g., Recent News, Competitor Landscape (comma-separated)"
                    />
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
          <ReportCard>
            <ReportHeader>
              <ReportTitle>{report.query || activeQuery}</ReportTitle>
              <ReportType>Report Type: {(report.report_type || reportType).replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}</ReportType>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                <Button type="button" onClick={handleDownloadPdf} size="small">
                  <FiDownload style={{ marginRight: '0.4rem' }} />
                  Download PDF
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
                <h3>Sources</h3>
                <SourcesList>
                  {report.sources.map((source, index) => (
                    <SourceItem key={source.id || index}>
                      <div>
                        <strong>{source.source}</strong>
                        {source.date && <div>{source.date}</div>}
                      </div>
                      <SourceScore>
                        Relevance: {Math.round(source.relevance_score * 100)}%
                      </SourceScore>
                    </SourceItem>
                  ))}
                </SourcesList>
              </SourcesSection>
            )}
          </ReportCard>
        )}
      </div>
    </PageContainer>
  );
};

export default ReportGenerator;