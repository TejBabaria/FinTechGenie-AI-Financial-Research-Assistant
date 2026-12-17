import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import api, { detectDocumentType } from '../services/api';
import { FiUpload, FiCheck, FiAlertCircle, FiLoader, FiFileText, FiDatabase, FiFile } from 'react-icons/fi';
import Card from '../components/Card';
import Button from '../components/Button';

const PageContainer = styled.div`
  padding: 3rem 0;
`;

const PageTitle = styled.h1`
  text-align: center;
  margin-bottom: 2rem;
`;

const IndexingOptions = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 2rem;
  margin-bottom: 3rem;
`;

const OptionCard = styled(Card)`
  display: flex;
  flex-direction: row;
  align-items: center;
  text-align: left;
  gap: 1rem;
  padding: 1rem 1.25rem;
  cursor: pointer;
  border: 2px solid ${props => props.selected ? props.theme.colors.primary : props.theme.colors.border};
  transition: ${props => props.theme.transitions.default};
  
  &:hover {
    transform: translateY(-2px);
  }
`;

const OptionIcon = styled.div`
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 12px;
  background-color: ${props => props.theme.colors.primary}22;
  color: ${props => props.theme.colors.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.25rem;
`;

const FormCard = styled(Card)`
  max-width: 800px;
  margin: 0 auto;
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

const FileInput = styled.div`
  border: 2px dashed ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.medium};
  padding: 2rem;
  text-align: center;
  transition: ${props => props.theme.transitions.default};
  cursor: pointer;
  
  &:hover {
    border-color: ${props => props.theme.colors.primary};
  }
  
  input {
    display: none;
  }
`;

const FileInputIcon = styled.div`
  font-size: 2.5rem;
  color: ${props => props.theme.colors.primary};
  margin-bottom: 1rem;
`;

const ButtonContainer = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: 2rem;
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

const SuccessMessage = styled.div`
  background-color: ${props => props.theme.colors.success}22;
  color: ${props => props.theme.colors.success};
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

const LoadingContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  color: ${props => props.theme.colors.primary};
  
  svg {
    animation: spin 1.5s linear infinite;
    margin-right: 0.5rem;
  }
  
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
`;

const DataIndexer = () => {
  const navigate = useNavigate();
  const [indexType, setIndexType] = useState('pdf');
  const [file, setFile] = useState(null);
  const [textContent, setTextContent] = useState('');
  const [source, setSource] = useState('');
  const [docType, setDocType] = useState('');
  const [selectionSource, setSelectionSource] = useState(null); // 'auto' | 'manual' | null
  const [detecting, setDetecting] = useState(false);
  const [detectedLabel, setDetectedLabel] = useState('');
  const [detectAmbiguous, setDetectAmbiguous] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const detectReqIdRef = useRef(0);
  const selectionSourceRef = useRef(null);
  
  // CSV specific fields
  const [textColumn, setTextColumn] = useState('');
  const [sourceColumn, setSourceColumn] = useState('');
  const [dateColumn, setDateColumn] = useState('');
  
  // JSON specific fields
  const [textField, setTextField] = useState('');
  const [sourceField, setSourceField] = useState('');
  const [dateField, setDateField] = useState('');

  const invalidateAutoDetection = ({ clearManual = false } = {}) => {
    detectReqIdRef.current += 1;
    setDetecting(false);
    setDetectedLabel('');
    setDetectAmbiguous(false);
    if (clearManual || selectionSourceRef.current !== 'manual') {
      selectionSourceRef.current = null;
      setSelectionSource(null);
      setDocType('');
    }
  };

  const clearDetection = () => {
    invalidateAutoDetection({ clearManual: true });
  };

  const handleDocTypeChange = (e) => {
    const value = e.target.value;
    const nextSource = value ? 'manual' : null;
    selectionSourceRef.current = nextSource;
    setSelectionSource(nextSource);
    setDocType(value);
  };

  const runDetection = async (targetFile, targetType, colName, fieldName) => {
    if (!targetFile) return;
    if (targetType === 'csv' && !colName.trim()) return;
    if (targetType === 'json' && !fieldName.trim()) return;

    const reqId = ++detectReqIdRef.current;
    setDetecting(true);
    setDetectedLabel('');
    setDetectAmbiguous(false);
    setError('');

    try {
      const fd = new FormData();
      fd.append('file', targetFile);
      fd.append('index_type', targetType);
      if (targetType === 'csv') fd.append('text_column', colName.trim());
      if (targetType === 'json') fd.append('text_field', fieldName.trim());

      const res = await detectDocumentType(fd);
      if (reqId !== detectReqIdRef.current) return;

      if (!res.ambiguous && res.detected_type) {
        setDetectedLabel(res.detected_label);
        setDetectAmbiguous(false);
        if (selectionSourceRef.current !== 'manual') {
          selectionSourceRef.current = 'auto';
          setSelectionSource('auto');
          setDocType(res.detected_type);
        }
      } else {
        setDetectedLabel('');
        setDetectAmbiguous(true);
        if (selectionSourceRef.current !== 'manual') {
          selectionSourceRef.current = null;
          setSelectionSource(null);
          setDocType('');
        }
      }
    } catch (err) {
      if (reqId !== detectReqIdRef.current) return;
      setDetectedLabel('');
      setDetectAmbiguous(false);
      if (selectionSourceRef.current !== 'manual') {
        selectionSourceRef.current = null;
        setSelectionSource(null);
        setDocType('');
      }
      setError(err.response?.data?.detail || 'Could not inspect document content.');
    } finally {
      if (reqId === detectReqIdRef.current) setDetecting(false);
    }
  };

  useEffect(() => {
    if (!file) return;
    if (indexType === 'pdf') {
      runDetection(file, 'pdf', '', '');
      return;
    }
    if (indexType === 'csv') {
      invalidateAutoDetection({ clearManual: false });
      if (textColumn.trim()) {
        const t = setTimeout(() => runDetection(file, 'csv', textColumn, ''), 500);
        return () => clearTimeout(t);
      }
      return;
    }
    if (indexType === 'json') {
      invalidateAutoDetection({ clearManual: false });
      if (textField.trim()) {
        const t = setTimeout(() => runDetection(file, 'json', '', textField), 500);
        return () => clearTimeout(t);
      }
    }
  }, [file, indexType, textColumn, textField]);
  
  const handleFileChange = (e) => {
    if (e.target.files.length > 0) {
      clearDetection();
      setError('');
      setSuccess('');
      setFile(e.target.files[0]);
      e.target.value = '';
    }
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    
    try {
      let response;
      
      if (!file) {
        setError('Please select a file to upload.');
        setLoading(false);
        return;
      }
      if (!docType) {
        setError('Please select a document type before indexing.');
        setLoading(false);
        return;
      }

      if (indexType === 'csv' && file) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('text_column', textColumn);
        formData.append('source_column', sourceColumn);
        formData.append('date_column', dateColumn);
        formData.append('doc_type', docType);
        
        response = await api.post('/index-csv', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });
      } else if (indexType === 'json' && file) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('text_field', textField);
        formData.append('source_field', sourceField);
        formData.append('date_field', dateField);
        formData.append('doc_type', docType);
        
        response = await api.post('/index-json', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });
      } else if (indexType === 'pdf' && file) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('source', source);
        formData.append('doc_type', docType);

        response = await api.post('/index-pdf', formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        });
      }
      
      setSuccess(`Successfully indexed ${response.data.indexed_documents ?? 1} documents!`);
      
      // Reset form
      setFile(null);
      clearDetection();
      setTextContent('');
      if (indexType === 'text') {
        setSource('');
      }
    } catch (err) {
      console.error('Error indexing data:', err);
      setError(err.response?.data?.detail || 'Failed to index data. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
  const renderForm = () => {
    if (!indexType) return null;
    
    return (
      <FormCard>
        {error && (
          <ErrorMessage>
            <FiAlertCircle />
            {error}
          </ErrorMessage>
        )}
        
        {success && (
          <SuccessMessage style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <span style={{ display: 'flex', alignItems: 'center' }}>
              <FiCheck />
              {success}
            </span>
            <Button type="button" size="small" onClick={() => navigate('/generate-report')}>
              Generate Report Using These Sources
            </Button>
          </SuccessMessage>
        )}
        
        <form onSubmit={handleSubmit}>
          {indexType === 'text' && (
            <>
              <FormGroup>
                <Label htmlFor="textContent">Text Content</Label>
                <textarea
                  id="textContent"
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Enter the text content to index"
                  required
                  style={{
                    width: '100%',
                    minHeight: '200px',
                    padding: '0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid #E5E7EB',
                    resize: 'vertical'
                  }}
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="source">Source</Label>
                <Input
                  id="source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="Enter the source of this text (e.g., 'Annual Report 2023')"
                  required
                />
              </FormGroup>
            </>
          )}
          
          {indexType === 'pdf' && (
            <>
              <FormGroup>
                <Label>Upload PDF File</Label>
                <FileInput onClick={() => document.getElementById('pdf-file-input').click()}>
                  <input
                    id="pdf-file-input"
                    type="file"
                    accept=".pdf"
                    onChange={handleFileChange}
                  />
                  <FileInputIcon>
                    <FiUpload />
                  </FileInputIcon>
                  <p>{file ? file.name : 'Click to select a PDF file'}</p>
                </FileInput>
              </FormGroup>

              <FormGroup>
                <Label htmlFor="pdf-source">Source (Optional)</Label>
                <Input
                  id="pdf-source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="E.g., Annual Report 2025, Investor Presentation"
                />
              </FormGroup>
            </>
          )}

          {indexType === 'csv' && (
            <>
              <FormGroup>
                <Label>Upload CSV File</Label>
                <FileInput onClick={() => document.getElementById('csvFile').click()}>
                  <input
                    id="csvFile"
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                  />
                  <FileInputIcon>
                    <FiUpload />
                  </FileInputIcon>
                  <p>{file ? file.name : 'Click to upload a CSV file'}</p>
                </FileInput>
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="textColumn">Text Column</Label>
                <Input
                  id="textColumn"
                  value={textColumn}
                  onChange={(e) => setTextColumn(e.target.value)}
                  placeholder="Column name containing the text to index"
                  required
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="sourceColumn">Source Column (optional)</Label>
                <Input
                  id="sourceColumn"
                  value={sourceColumn}
                  onChange={(e) => setSourceColumn(e.target.value)}
                  placeholder="Column name containing source information"
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="dateColumn">Date Column (optional)</Label>
                <Input
                  id="dateColumn"
                  value={dateColumn}
                  onChange={(e) => setDateColumn(e.target.value)}
                  placeholder="Column name containing date information"
                />
              </FormGroup>
            </>
          )}
          
          {indexType === 'json' && (
            <>
              <FormGroup>
                <Label>Upload JSON File</Label>
                <FileInput onClick={() => document.getElementById('jsonFile').click()}>
                  <input
                    id="jsonFile"
                    type="file"
                    accept=".json"
                    onChange={handleFileChange}
                  />
                  <FileInputIcon>
                    <FiUpload />
                  </FileInputIcon>
                  <p>{file ? file.name : 'Click to upload a JSON file'}</p>
                </FileInput>
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="textField">Text Field</Label>
                <Input
                  id="textField"
                  value={textField}
                  onChange={(e) => setTextField(e.target.value)}
                  placeholder="Field name containing the text to index"
                  required
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="sourceField">Source Field (optional)</Label>
                <Input
                  id="sourceField"
                  value={sourceField}
                  onChange={(e) => setSourceField(e.target.value)}
                  placeholder="Field name containing source information"
                />
              </FormGroup>
              
              <FormGroup>
                <Label htmlFor="dateField">Date Field (optional)</Label>
                <Input
                  id="dateField"
                  value={dateField}
                  onChange={(e) => setDateField(e.target.value)}
                  placeholder="Field name containing date information"
                />
              </FormGroup>
            </>
          )}
          
          <FormGroup>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <Label htmlFor="docType" style={{ marginBottom: 0 }}>Document Type *</Label>
              {detecting && (
                <span style={{ fontSize: '0.82rem', color: '#60A5FA' }}>Detecting type from content...</span>
              )}
              {!detecting && detectedLabel && (
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#34D399' }}>
                  {selectionSource === 'manual'
                    ? `Detected suggestion: ${detectedLabel} (using your selection)`
                    : `Detected: ${detectedLabel}`}
                </span>
              )}
              {!detecting && detectAmbiguous && (
                <span style={{ fontSize: '0.82rem', color: '#FBBF24' }}>
                  {selectionSource === 'manual'
                    ? 'Ambiguous content (using your selection)'
                    : 'Ambiguous content — please choose a type'}
                </span>
              )}
            </div>
            <select
              id="docType"
              value={docType}
              onChange={handleDocTypeChange}
              required
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid #293449',
              }}
            >
              <option value="">-- Select Document Type --</option>
              <option value="financial_report">Financial Report</option>
              <option value="news_article">News Article</option>
              <option value="market_analysis">Market Analysis</option>
              <option value="company_filing">Company Filing</option>
              <option value="research_paper">Research Paper</option>
            </select>
          </FormGroup>
          
          <ButtonContainer>
            {loading ? (
              <LoadingContainer>
                <FiLoader />
                Indexing data...
              </LoadingContainer>
            ) : (
              <Button type="submit">
                Index Data
              </Button>
            )}
          </ButtonContainer>
        </form>
      </FormCard>
    );
  };
  
  return (
    <PageContainer>
      <div className="container">
        <PageTitle style={{ marginBottom: '0.5rem' }}>Upload Supporting Documents</PageTitle>
        <p style={{ textAlign: 'center', opacity: 0.75, marginBottom: '2rem' }}>
          Upload company reports, filings, or financial data to ground future AI reports.
        </p>
        
        <IndexingOptions>
          <OptionCard 
            selected={indexType === 'pdf'} 
            onClick={() => { setIndexType('pdf'); setFile(null); clearDetection(); setError(''); setSuccess(''); }}
          >
            <OptionIcon>
              <FiUpload />
            </OptionIcon>
            <h3>PDF File</h3>
            <p>Extract and index text from a financial PDF document.</p>
          </OptionCard>

          <OptionCard 
            selected={indexType === 'csv'} 
            onClick={() => { setIndexType('csv'); setFile(null); clearDetection(); setError(''); setSuccess(''); }}
          >
            <OptionIcon>
              <FiDatabase />
            </OptionIcon>
            <h3>CSV File</h3>
            <p>Index structured data from a CSV file with multiple entries.</p>
          </OptionCard>
          
          <OptionCard 
            selected={indexType === 'json'} 
            onClick={() => { setIndexType('json'); setFile(null); clearDetection(); setError(''); setSuccess(''); }}
          >
            <OptionIcon>
              <FiFile />
            </OptionIcon>
            <h3>JSON File</h3>
            <p>Index data from a JSON file with nested structures.</p>
          </OptionCard>
        </IndexingOptions>
        
        {renderForm()}
      </div>
    </PageContainer>
  );
};

export default DataIndexer;