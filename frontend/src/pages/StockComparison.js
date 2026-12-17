import React, { useState } from 'react';
import styled from 'styled-components';
import { fetchNews } from '../services/api';
import { FiLoader, FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import Card from '../components/Card';
import Button from '../components/Button';
import StockAutocomplete from '../components/StockAutocomplete';
import { INDIAN_STOCKS } from '../data/indianStocks';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';

// Register ChartJS components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

// Styled components
const PageContainer = styled.div`
  padding: 3rem 0;
  max-width: 1200px;
  margin: 0 auto;
`;

const ComparisonContainer = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-top: 2rem;

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

// Add this styled component
const ChartSection = styled.div`
  margin-top: 2rem;
  padding: 1.5rem;
  background: ${props => props.theme.colors.background};
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.medium};
`;

const ComparisonCard = styled(Card)`
  padding: 1.5rem;
`;

const ComparisonSection = styled.div`
  margin-bottom: 1.5rem;
`;

const PageTitle = styled.h1`
  color: ${props => props.theme.colors.primary};
  margin-bottom: 2rem;
  font-size: 2.5rem;
`;

const FormContainer = styled.form`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

const FormGroup = styled.div`
  margin-bottom: 1rem;
`;

const Label = styled.label`
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  color: ${props => props.theme.colors.text};
`;

const Input = styled.input`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid ${props => props.theme.colors.border};
  border-radius: ${props => props.theme.borderRadius.small};
  font-size: 1rem;
`;

const LoadingContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
  color: ${props => props.theme.colors.primary};
`;

const ErrorContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  color: ${props => props.theme.colors.error};
  background: ${props => props.theme.colors.error}11;
  border-radius: ${props => props.theme.borderRadius.small};
  margin: 1rem 0;
`;

const StockComparison = () => {
  const [stock1, setStock1] = useState('');
  const [stock2, setStock2] = useState('');
  const [comparisonData, setComparisonData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCompare = async (e) => {
    e.preventDefault();
    setComparisonData(null);
    setError('');
    
    if (!stock1 || !stock2) {
      setError('Please select both stocks from the list');
      return;
    }
    if (!INDIAN_STOCKS.includes(stock1) || !INDIAN_STOCKS.includes(stock2)) {
      setError('Please select valid stocks from the dropdown list');
      return;
    }
    if (stock1 === stock2) {
      setError('Please select two different stocks to compare');
      return;
    }
    
    setLoading(true);
  
    try {
      const [stock1Data, stock2Data] = await Promise.all([
        fetchNews({ stock_name: stock1, index_data: false }),
        fetchNews({ stock_name: stock2, index_data: false })
      ]);
  
      if (!stock1Data?.data?.[0] || !stock2Data?.data?.[0]) {
        throw new Error('Could not fetch data for one or both stocks (note: market indices like NIFTY 50 are not supported by the equity API)');
      }
  
      setComparisonData({
        stock1: stock1Data.data[0],
        stock2: stock2Data.data[0]
      });
    } catch (err) {
      console.error('Comparison error:', err);
      setError(err.message || 'Failed to fetch comparison data');
    } finally {
      setLoading(false);
    }
  };

  const renderComparison = () => {
    if (!comparisonData) return null;

    const { stock1: data1, stock2: data2 } = comparisonData;

    // Helper function to read own-company fundamentals (never fall back to competitor[0])
    const getMarketCap = (data) => {
      const raw = data.raw_data || {};
      const mc =
        raw.stockDetailsReusableData?.marketCap ||
        raw.keyMetrics?.marketCap ||
        raw.marketCap;
      if (!mc) return null;
      const val = typeof mc === 'string' ? parseFloat(mc.replace(/[^\d.]/g, '')) : parseFloat(mc);
      return Number.isNaN(val) ? null : val;
    };

    const getPERatio = (data) => {
      const raw = data.raw_data || {};
      const pe =
        raw.stockDetailsReusableData?.pE ||
        raw.stockDetailsReusableData?.priceToEarningsValueRatio ||
        raw.keyMetrics?.peRatio ||
        raw.peRatio;
      if (!pe) return null;
      const val = parseFloat(pe);
      return Number.isNaN(val) ? null : val;
    };

    const selectComparableFinancials = (d1, d2) => {
      const f1 = [...(d1.raw_data?.financials || [])];
      const f2 = [...(d2.raw_data?.financials || [])];
      const sortDesc = (arr) =>
        arr.sort((a, b) => {
          const fyDiff = (parseInt(b.FiscalYear, 10) || 0) - (parseInt(a.FiscalYear, 10) || 0);
          if (fyDiff !== 0) return fyDiff;
          return String(b.EndDate || '').localeCompare(String(a.EndDate || ''));
        });
      sortDesc(f1);
      sortDesc(f2);

      const getMeta = (s) => ({
        fy: String(s.FiscalYear || '').trim(),
        type: String(s.Type || '').trim().toLowerCase(),
        endDate: String(s.EndDate || '').trim(),
        quarter: String(s.Quarter || s.quarter || s.fiscalPeriodNumber || '').trim(),
        basis: String(s.Basis || s.basis || s.reportingBasis || s.ReportingBasis || '').trim().toLowerCase(),
        unit: String(s.Unit || s.unit || s.currencyUnit || s.CurrencyUnit || '').trim().toLowerCase(),
      });

      const isComplete = (m) =>
        Boolean(m.fy && m.type && m.endDate && m.basis && m.basis !== 'unknown' && m.unit && m.unit !== 'unknown') &&
        (m.type !== 'quarterly' || Boolean(m.quarter));

      for (const s1 of f1) {
        const m1 = getMeta(s1);
        if (!isComplete(m1)) continue;
        const match = f2.find((s2) => {
          const m2 = getMeta(s2);
          if (!isComplete(m2)) return false;
          return (
            m1.fy === m2.fy &&
            m1.type === m2.type &&
            m1.endDate === m2.endDate &&
            m1.quarter === m2.quarter &&
            m1.basis === m2.basis &&
            m1.unit === m2.unit
          );
        });
        if (match) {
          return { stmt1: s1, stmt2: match, compatible: true };
        }
      }
      return { stmt1: f1[0] || null, stmt2: f2[0] || null, compatible: false };
    };

    const { stmt1, stmt2, compatible: periodsCompatible } = selectComparableFinancials(data1, data2);
    const formatPeriodLabel = (stmt) =>
      stmt ? `FY${stmt.FiscalYear || 'N/A'} ${stmt.Type || ''} (ended ${stmt.EndDate || 'N/A'})` : 'No period data';

    return (
      <>
        <ComparisonContainer>
          <ComparisonCard>
            <h2>{data1.raw_data?.companyName}</h2>
            <ComparisonSection>
              <h3>Company Overview</h3>
              <p>{data1.raw_data?.companyProfile?.companyDescription}</p>
            </ComparisonSection>
            
            <ComparisonSection>
              <h3>Stock Performance</h3>
              <p>Current Price: ₹{data1.raw_data?.currentPrice?.NSE || data1.raw_data?.currentPrice?.BSE || 'N/A'}</p>
              <p>Market Cap: {getMarketCap(data1) !== null ? `₹${getMarketCap(data1).toLocaleString('en-IN')} Cr` : 'N/A'}</p>
              <p>P/E Ratio: {getPERatio(data1) !== null ? getPERatio(data1) : 'N/A'}</p>
            </ComparisonSection>

            <ComparisonSection>
              <h3>Financial Metrics</h3>
              <p style={{ fontSize: '0.85rem', opacity: 0.85 }}>Period: {formatPeriodLabel(stmt1)}</p>
              {!periodsCompatible && (
                <p style={{ fontSize: '0.85rem', color: '#FBBF24' }}>
                  Compatible fiscal period, quarter/end date, reporting basis, and unit unavailable between both companies.
                </p>
              )}
              {periodsCompatible && stmt1?.stockFinancialMap && 
                Object.entries(stmt1.stockFinancialMap).map(([category, items]) => (
                  <div key={category}>
                    <h4>{category}</h4>
                    {items.slice(0, 3).map((item, idx) => (
                      <p key={idx}>{item.displayName}: {item.value}</p>
                    ))}
                  </div>
                ))
              }
            </ComparisonSection>
          </ComparisonCard>

          <ComparisonCard>
            <h2>{data2.raw_data?.companyName}</h2>
            <ComparisonSection>
              <h3>Company Overview</h3>
              <p>{data2.raw_data?.companyProfile?.companyDescription}</p>
            </ComparisonSection>
            
            <ComparisonSection>
              <h3>Stock Performance</h3>
              <p>Current Price: ₹{data2.raw_data?.currentPrice?.NSE || data2.raw_data?.currentPrice?.BSE || 'N/A'}</p>
              <p>Market Cap: {getMarketCap(data2) !== null ? `₹${getMarketCap(data2).toLocaleString('en-IN')} Cr` : 'N/A'}</p>
              <p>P/E Ratio: {getPERatio(data2) !== null ? getPERatio(data2) : 'N/A'}</p>
            </ComparisonSection>

            <ComparisonSection>
              <h3>Financial Metrics</h3>
              <p style={{ fontSize: '0.85rem', opacity: 0.85 }}>Period: {formatPeriodLabel(stmt2)}</p>
              {!periodsCompatible && (
                <p style={{ fontSize: '0.85rem', color: '#FBBF24' }}>
                  Compatible fiscal period, quarter/end date, reporting basis, and unit unavailable between both companies.
                </p>
              )}
              {periodsCompatible && stmt2?.stockFinancialMap && 
                Object.entries(stmt2.stockFinancialMap).map(([category, items]) => (
                  <div key={category}>
                    <h4>{category}</h4>
                    {items.slice(0, 3).map((item, idx) => (
                      <p key={idx}>{item.displayName}: {item.value}</p>
                    ))}
                  </div>
                ))
              }
            </ComparisonSection>
          </ComparisonCard>
        </ComparisonContainer>

        <ChartSection>
          <h3>Share Price Comparison (₹)</h3>
          <Bar
            data={{
              labels: [data1.raw_data?.companyName || stock1, data2.raw_data?.companyName || stock2],
              datasets: [
                {
                  label: 'NSE/BSE Price (₹)',
                  data: [
                    parseFloat(data1.raw_data?.currentPrice?.NSE || data1.raw_data?.currentPrice?.BSE || 0),
                    parseFloat(data2.raw_data?.currentPrice?.NSE || data2.raw_data?.currentPrice?.BSE || 0),
                  ],
                  backgroundColor: ['rgba(0, 102, 235, 0.7)', 'rgba(59, 130, 246, 0.7)']
                }
              ]
            }}
            options={{
              responsive: true,
              scales: {
                y: {
                  beginAtZero: true
                }
              }
            }}
          />
        </ChartSection>
      </>
    );
  };

  // Update the return statement in the component
  return (
    <PageContainer>
      <PageTitle>Stock Comparison Analysis</PageTitle>
      
      <FormContainer onSubmit={handleCompare}>
        <FormGroup>
          <Label>First Stock</Label>
          <StockAutocomplete
            value={stock1}
            onChange={setStock1}
            options={INDIAN_STOCKS}
            placeholder="Start typing (e.g., Tata Motors)"
            strict={true}
          />
        </FormGroup>
        
        <FormGroup>
          <Label>Second Stock</Label>
          <StockAutocomplete
            value={stock2}
            onChange={setStock2}
            options={INDIAN_STOCKS}
            placeholder="Start typing (e.g., Reliance)"
            strict={true}
          />
        </FormGroup>
        
        <Button 
          type="submit" 
          leftIcon={<FiRefreshCw />}
          style={{ gridColumn: '1 / -1' }}
        >
          Compare Stocks
        </Button>
      </FormContainer>
  
      {loading && (
        <LoadingContainer>
          <FiLoader style={{ animation: 'spin 1s linear infinite' }} />
          <span>Loading comparison data...</span>
        </LoadingContainer>
      )}
  
      {error && (
        <ErrorContainer>
          <FiAlertCircle />
          <span>{error}</span>
        </ErrorContainer>
      )}
  
      {renderComparison()}
    </PageContainer>
  );
};

export default StockComparison;