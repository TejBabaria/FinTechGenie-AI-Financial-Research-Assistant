import React from 'react';
import styled from 'styled-components';
import { motion } from 'framer-motion';
import { FiGithub, FiLinkedin, FiTwitter, FiMail } from 'react-icons/fi';
import Card from '../components/Card';
import Button from '../components/Button';

const PageContainer = styled.div`
  padding: 3rem 0;
`;

const PageTitle = styled.h1`
  text-align: center;
  margin-bottom: 2rem;
`;

const AboutSection = styled.section`
  margin-bottom: 4rem;
`;

const AboutContent = styled.div`
  max-width: 800px;
  margin: 0 auto;
  line-height: 1.8;
  
  p {
    margin-bottom: 1.5rem;
  }
`;

const TechStackSection = styled.section`
  margin-bottom: 4rem;
`;

const TechStackGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 2rem;
  margin-top: 2rem;
`;

const TechCard = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2rem;
`;

const TechLogo = styled.div`
  width: 72px;
  height: 72px;
  margin-bottom: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
  background: ${props => props.theme.colors.backgroundSecondary || 'rgba(59, 130, 246, 0.08)'};
  border: 1px solid ${props => props.theme.colors.border};
  padding: 14px;
  
  svg {
    width: 100%;
    height: 100%;
    display: block;
  }
`;

const TeamSection = styled.section`
  margin-bottom: 4rem;
`;

const TeamGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 2rem;
  margin-top: 2rem;
`;

const TeamMemberCard = styled(Card)`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 2rem;
`;

const TeamMemberPhoto = styled.div`
  width: 120px;
  height: 120px;
  border-radius: ${props => props.theme.borderRadius.full};
  overflow: hidden;
  margin-bottom: 1.5rem;
  
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const TeamMemberName = styled.h3`
  margin-bottom: 0.5rem;
`;

const TeamMemberRole = styled.div`
  color: ${props => props.theme.colors.textLight};
  margin-bottom: 1rem;
`;

const SocialLinks = styled.div`
  display: flex;
  gap: 1rem;
  margin-top: 1rem;
  
  a {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: ${props => props.theme.borderRadius.full};
    background-color: ${props => props.theme.colors.background};
    color: ${props => props.theme.colors.text};
    transition: ${props => props.theme.transitions.default};
    
    &:hover {
      background-color: ${props => props.theme.colors.primary};
      color: white;
      transform: translateY(-3px);
    }
  }
`;

const ContactSection = styled.section`
  text-align: center;
  padding: 3rem;
  background: linear-gradient(135deg, ${props => props.theme.colors.primary}22, ${props => props.theme.colors.secondary}22);
  border-radius: ${props => props.theme.borderRadius.large};
`;

const ContactTitle = styled.h2`
  margin-bottom: 1.5rem;
`;

const ContactText = styled.p`
  max-width: 600px;
  margin: 0 auto 2rem;
`;

const About = () => {
  return (
    <PageContainer>
      <div className="container">
        <PageTitle>About VittSaar</PageTitle>
        
        <AboutSection>
          <AboutContent>
            <p>
              VittSaar is an AI-powered financial research assistant designed to help investors, analysts, and financial professionals generate comprehensive reports and gain valuable insights from their data.
            </p>
            <p>
              Our platform leverages advanced natural language processing and machine learning technologies to analyze financial data, identify trends, and provide actionable recommendations. By combining the power of AI with domain-specific financial knowledge, VittSaar enables users to make more informed investment decisions.
            </p>
            <p>
              Whether you're conducting market analysis, equity research, or investment banking due diligence, VittSaar streamlines your workflow and enhances your research capabilities.
            </p>
          </AboutContent>
        </AboutSection>
        
        <TechStackSection>
          <h2 style={{ textAlign: 'center', marginBottom: '1.5rem' }}>Our Technology Stack</h2>
          
          <TechStackGrid>
            <TechCard>
              <TechLogo aria-hidden="true">
                <svg viewBox="-11.5 -10.23174 23 20.46348" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="0" cy="0" r="2.05" fill="#61dafb" />
                  <g stroke="#61dafb" strokeWidth="1" fill="none">
                    <ellipse rx="11" ry="4.2" />
                    <ellipse rx="11" ry="4.2" transform="rotate(60)" />
                    <ellipse rx="11" ry="4.2" transform="rotate(120)" />
                  </g>
                </svg>
              </TechLogo>
              <h3>React</h3>
              <p>Modern, responsive frontend user interface built with React and styled-components</p>
            </TechCard>
            
            <TechCard>
              <TechLogo aria-hidden="true">
                <svg viewBox="0 0 154 154" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="77" cy="77" r="77" fill="#05998B" />
                  <path d="M81.375 18.667l-38.75 70H77.5l-4.875 46.666 38.75-70H76.5z" fill="#FFFFFF" />
                </svg>
              </TechLogo>
              <h3>FastAPI</h3>
              <p>High-performance, easy-to-use API framework for our backend services</p>
            </TechCard>
            
            <TechCard>
              <TechLogo aria-hidden="true">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient id="geminiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#4285F4" />
                      <stop offset="50%" stopColor="#9B72CB" />
                      <stop offset="100%" stopColor="#D96570" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M12 2C12.3 7.4 16.6 11.7 22 12C16.6 12.3 12.3 16.6 12 22C11.7 16.6 7.4 12.3 2 12C7.4 11.7 11.7 7.4 12 2Z"
                    fill="url(#geminiGrad)"
                  />
                </svg>
              </TechLogo>
              <h3>Gemini AI</h3>
              <p>Advanced language model for generating comprehensive financial reports</p>
            </TechCard>
            
            <TechCard>
              <TechLogo aria-hidden="true">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none">
                  <path d="M12 2L17.5 8.5H14.5L18.5 14H15L19 19.5H5L9 14H5.5L9.5 8.5H6.5L12 2Z" fill="#00C4B4" />
                  <rect x="10.75" y="19.5" width="2.5" height="2.5" rx="0.5" fill="#00C4B4" />
                </svg>
              </TechLogo>
              <h3>Pinecone</h3>
              <p>Vector database for efficient semantic search and retrieval of financial data</p>
            </TechCard>
          </TechStackGrid>
        </TechStackSection>
        
        <ContactSection>
          <ContactTitle>Get in Touch</ContactTitle>
          <ContactText>
            Have questions about VittSaar or want to learn more about how our AI-powered financial research assistant can help your organization?
          </ContactText>
          <Button href="mailto:contact@vittsaar.com" size="large">
            Contact Us
          </Button>
        </ContactSection>
      </div>
    </PageContainer>
  );
};

export default About;