
import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom/client";
import { GoogleGenAI, Type, Chat } from "@google/genai";
import * as pdfjsLib from "pdfjs-dist";
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';


// Configure PDF.js worker to ensure it runs correctly in the browser environment.
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://esm.sh/pdfjs-dist@4.10.38/build/pdf.worker.mjs`;

declare global {
  interface Window {
    marked: {
      parse(markdown: string): string;
    };
  }
}

// --- Data Persistence Helpers ---
const getAllData = () => {
    try {
        const data = localStorage.getItem('propath_data');
        return data ? JSON.parse(data) : { users: {}, userData: {} };
    } catch {
        return { users: {}, userData: {} };
    }
};

const saveData = (data: any) => {
    localStorage.setItem('propath_data', JSON.stringify(data));
};

const getUserData = (username: string) => {
    const { userData } = getAllData();
    return userData[username] || {};
};

const saveUserData = (username: string, key: string, value: any) => {
    const allData = getAllData();
    if (!allData.userData[username]) {
        allData.userData[username] = {};
    }
    allData.userData[username][key] = value;
    saveData(allData);
};


const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

type Feature = "Chat" | "Resume" | "Roadmap" | "CoverLetter" | "Interview" | "Salary" | "History" | "Profile" | "ResumeBuilder";
type Message = {
  role: "user" | "model";
  text: string;
};

interface IResumeAnalysis {
  overallScore: number;
  sectionScores: { section: string; score: number }[];
  feedback: {
    pros: string;
    cons: string;
    improvements: string;
  };
}

interface ISalaryEstimate {
    minSalary: number;
    maxSalary: number;
    medianSalary: number;
    commentary: string;
}

const Loader = ({text}: {text?: string}) => (
    <div className="loader">
        {text ? <p className="loader-text">{text}</p> : (
            <>
                <div className="dot"></div>
                <div className="dot"></div>
                <div className="dot"></div>
            </>
        )}
    </div>
);


const CareerChat = ({ currentUser }: { currentUser: string }) => {
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
      const userData = getUserData(currentUser);
      const history: Message[] = userData.careerChatHistory || [];
      setMessages(history);

      const newChat = ai.chats.create({
          model: "gemini-2.5-flash",
          history: history.map(msg => ({
              role: msg.role,
              parts: [{ text: msg.text }]
          })).filter(msg => msg.parts[0].text.trim() !== ''),
          config: {
              systemInstruction:
                  "You are a friendly and professional AI Career Coach. Your goal is to provide helpful, encouraging, and specific advice on career-related questions. Keep your responses concise and easy to understand.",
          },
      });
      setChat(newChat);
  }, [currentUser]);
  
  useEffect(() => {
    // Only save if there are messages to prevent overwriting with an empty array on initial load
    if (messages.length > 0) {
      saveUserData(currentUser, 'careerChatHistory', messages);
    }
  }, [messages, currentUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleResetChat = () => {
    setLoading(true);
    setMessages([]);
    setInput('');
    saveUserData(currentUser, 'careerChatHistory', []);

    const newChat = ai.chats.create({
        model: "gemini-2.5-flash",
        history: [],
        config: {
            systemInstruction:
                "You are a friendly and professional AI Career Coach. Your goal is to provide helpful, encouraging, and specific advice on career-related questions. Keep your responses concise and easy to understand.",
        },
    });
    setChat(newChat);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !chat || loading) return;

    const userMessage: Message = { role: "user", text: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const result = await chat.sendMessageStream({ message: input });
      let modelResponse = "";
      setMessages((prev) => [...prev, { role: "model", text: "" }]);
      for await (const chunk of result) {
        modelResponse += chunk.text;
        setMessages((prev) => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1].text = modelResponse;
          return newMessages;
        });
      }
    } catch (error) {
      console.error("Error sending message:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "model",
          text: "Sorry, I encountered an error. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="feature-container animate-fade-in">
      <div className="feature-header">
        <h2 className="feature-title">Career Q&A Chatbot</h2>
        <button onClick={handleResetChat} className="reset-button" title="Start New Chat">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
            <span>New Chat</span>
        </button>
      </div>
      <div className="chat-window">
        <div className="chat-messages">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`chat-message ${msg.role}`}
              dangerouslySetInnerHTML={{ __html: window.marked.parse(msg.text) }}
            ></div>
          ))}
          {loading && messages[messages.length - 1]?.role === "user" && (
            <div className="chat-message model">
              <Loader />
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
        <form onSubmit={handleSubmit} className="chat-input-form">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a career question..."
            aria-label="Ask a career question"
            disabled={loading}
          />
          <button type="submit" className="primary-button" disabled={loading || !input.trim()}>
             <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};

const ResumeAnalyzer = ({ currentUser }: { currentUser: string }) => {
  const [resumeText, setResumeText] = useState("");
  const [analysis, setAnalysis] = useState<IResumeAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [displayScore, setDisplayScore] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isParsing, setIsParsing] = useState(false);

  useEffect(() => {
    const data = getUserData(currentUser);
    if (data.resumeAnalysis) {
      setResumeText(data.resumeAnalysis.text || "");
      setAnalysis(data.resumeAnalysis.analysis || null);
    }
  }, [currentUser]);

  useEffect(() => {
    if (analysis) {
        let start = 0;
        const end = analysis.overallScore;
        if (start === end) {
            setDisplayScore(end);
            return;
        }

        const duration = 1500; // ms
        const incrementTime = (duration / end);
        const timer = setInterval(() => {
            start += 1;
            setDisplayScore(start);
            if (start >= end) {
                setDisplayScore(end);
                clearInterval(timer);
            }
        }, incrementTime);

        return () => clearInterval(timer);
    }
  }, [analysis]);

  const handleReset = () => {
    setResumeText("");
    setAnalysis(null);
    setError("");
    setDisplayScore(0);
    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
    saveUserData(currentUser, 'resumeAnalysis', null);
  };


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setResumeText("");
      setAnalysis(null);
      setDisplayScore(0);
      setError("");

      if (file.type === "text/plain") {
        const reader = new FileReader();
        reader.onload = (event) => {
          setResumeText(event.target?.result as string);
        };
        reader.readAsText(file);
      } else if (file.type === "application/pdf") {
        setIsParsing(true);
        const reader = new FileReader();
        reader.onload = async (event) => {
          const arrayBuffer = event.target?.result as ArrayBuffer;
          if (arrayBuffer) {
            try {
              const loadingTask = pdfjsLib.getDocument(arrayBuffer);
              const pdf = await loadingTask.promise;
              let fullText = "";
              for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                const pageText = textContent.items.map(item => ('str' in item ? item.str : '')).join(' ');
                fullText += pageText + "\n";
              }
              setResumeText(fullText.trim());
            } catch (pdfError) {
              console.error("Error parsing PDF:", pdfError);
              setError("Failed to read PDF. It may be corrupted or protected.");
            } finally {
              setIsParsing(false);
            }
          }
        };
        reader.readAsArrayBuffer(file);
      } else {
        setError("Please upload a .txt or .pdf file.");
      }
    }
  };

  const handleAnalyze = async () => {
    if (!resumeText.trim()) {
      setError("Please upload or paste resume text.");
      return;
    }
    setLoading(true);
    setError("");
    setAnalysis(null);
    setDisplayScore(0);

    const schema = {
      type: Type.OBJECT,
      properties: {
        overallScore: { type: Type.NUMBER, description: "Overall ATS score out of 100." },
        sectionScores: {
          type: Type.ARRAY,
          description: "Scores for specific resume sections.",
          items: {
            type: Type.OBJECT,
            properties: {
              section: { type: Type.STRING },
              score: { type: Type.NUMBER },
            },
            required: ["section", "score"],
          },
        },
        feedback: {
          type: Type.OBJECT,
          properties: {
            pros: { type: Type.STRING, description: "Strengths of the resume, formatted as markdown." },
            cons: { type: Type.STRING, description: "Weaknesses of the resume, formatted as markdown." },
            improvements: { type: Type.STRING, description: "Actionable improvement suggestions, formatted as markdown." },
          },
          required: ["pros", "cons", "improvements"],
        },
      },
      required: ["overallScore", "sectionScores", "feedback"],
    };

    const prompt = `You are an expert ATS (Applicant Tracking System) and a professional career coach. Analyze the following resume content. Provide an overall ATS score out of 100. Then, provide scores for each key section (like Summary, Experience, Skills, Education) out of 100. Finally, give detailed feedback including pros, cons, and actionable suggestions for improvement. Structure your response in the provided JSON format. Resume content: \n\n${resumeText}`;

    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      });

      const result = JSON.parse(response.text);
      setAnalysis(result);
      saveUserData(currentUser, 'resumeAnalysis', { text: resumeText, analysis: result });
    } catch (err) {
      console.error(err);
      setError("Failed to analyze resume. The AI might be busy. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="feature-container animate-fade-in">
        <div className="feature-header">
            <h2 className="feature-title">AI Resume Analyzer</h2>
            <button onClick={handleReset} className="reset-button" title="Start New Analysis">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                <span>New Analysis</span>
            </button>
        </div>
      <div className="form-group">
        <label htmlFor="resume-upload">Upload Resume (.txt or .pdf)</label>
        <div className="file-upload-area" onClick={() => !isParsing && fileInputRef.current?.click()}>
          <input type="file" accept=".txt,.pdf" onChange={handleFileChange} ref={fileInputRef} id="resume-upload" disabled={isParsing}/>
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          <p>{isParsing ? "Reading PDF file..." : resumeText ? "File loaded. Ready to analyze." : "Click or drag to select a .txt or .pdf file"}</p>
        </div>
      </div>
      <div className="form-group">
        <label htmlFor="resume-text">Or paste your resume text here</label>
        <textarea
          id="resume-text"
          rows={10}
          value={resumeText}
          onChange={(e) => {
            setResumeText(e.target.value);
            setAnalysis(null);
            setDisplayScore(0);
            setError("");
          }}
          placeholder="Paste resume content here..."
          disabled={isParsing}
        ></textarea>
      </div>
      <button className="primary-button" onClick={handleAnalyze} disabled={loading || isParsing || !resumeText.trim()}>
        {loading ? "Analyzing..." : "Analyze Resume"}
      </button>

      {(loading || isParsing) && <Loader />}
      {error && <p className="error-message">{error}</p>}

      {analysis && (
        <div className={`results-container analysis-results ${analysis ? 'animate-results' : ''}`}>
          <h3>Analysis Results</h3>
          <div className="card score-display">
            <h4>Overall ATS Score</h4>
            <div
              className="score-circle"
              style={{ background: `conic-gradient(var(--primary-color) ${displayScore * 3.6}deg, var(--border-color-light) 0deg)` }}
            >
              <span>{displayScore}</span>
            </div>
          </div>
          <div className="card">
            <h4>Section Scores</h4>
            <div className="section-scores">
              {analysis.sectionScores.map((item, index) => (
                <div key={item.section} className="section-score" style={{ animationDelay: `${index * 100}ms` }}>
                  <p>{item.section}</p>
                  <p className="score-value">{item.score}/100</p>
                </div>
              ))}
            </div>
          </div>
          <div className="card feedback-section">
            <h4>Pros</h4>
            <div dangerouslySetInnerHTML={{ __html: window.marked.parse(analysis.feedback.pros) }}></div>
          </div>
          <div className="card feedback-section">
            <h4>Cons</h4>
            <div dangerouslySetInnerHTML={{ __html: window.marked.parse(analysis.feedback.cons) }}></div>
          </div>
          <div className="card feedback-section">
            <h4>Improvements</h4>
            <div dangerouslySetInnerHTML={{ __html: window.marked.parse(analysis.feedback.improvements) }}></div>
          </div>
        </div>
      )}
    </div>
  );
};

// --- START: RESUME BUILDER ---

interface IResumeData {
    personalInfo: {
        name: string;
        title: string;
        email: string;
        phone: string;
        location: string;
        linkedin: string;
    };
    summary: string;
    experience: { id: string; role: string; company: string; years: string; description: string }[];
    education: { id: string; degree: string; school: string; years: string }[];
    skills: string;
    projects: string;
}

const ResumeBuilder = ({ currentUser }: { currentUser: string }) => {
    const initialResumeState: IResumeData = {
        personalInfo: { name: '', title: '', email: '', phone: '', location: '', linkedin: '' },
        summary: '',
        experience: [],
        education: [],
        skills: '',
        projects: ''
    };

    const [step, setStep] = useState(1);
    const [selectedTemplate, setSelectedTemplate] = useState(0);
    const [resume, setResume] = useState<IResumeData>(initialResumeState);
    const [profileImage, setProfileImage] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [exportingMessage, setExportingMessage] = useState('');
    const [zoom, setZoom] = useState(0.5);

    const previewRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const data = getUserData(currentUser).resumeBuilder;
        if (data) {
            setStep(data.step || 1);
            setSelectedTemplate(data.selectedTemplate || 0);
            setResume(data.resume || initialResumeState);
            setProfileImage(data.profileImage || null);
        }
    }, [currentUser]);

    useEffect(() => {
        const dataToSave = { step, selectedTemplate, resume, profileImage };
        saveUserData(currentUser, 'resumeBuilder', dataToSave);
    }, [step, selectedTemplate, resume, profileImage, currentUser]);

    const handlePersonalInfoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setResume(prev => ({ ...prev, personalInfo: { ...prev.personalInfo, [e.target.name]: e.target.value } }));
    };
    
    const handleGenericChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setResume(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setProfileImage(event.target?.result as string);
            };
            reader.readAsDataURL(e.target.files[0]);
        }
    };
    
    const addExperience = () => {
        setResume(prev => ({ ...prev, experience: [...prev.experience, { id: `exp-${Date.now()}`, role: '', company: '', years: '', description: '' }] }));
    };

    const removeExperience = (id: string) => {
        setResume(prev => ({ ...prev, experience: prev.experience.filter(exp => exp.id !== id) }));
    };

    const handleExperienceChange = (id: string, e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setResume(prev => ({
            ...prev,
            experience: prev.experience.map(exp => exp.id === id ? { ...exp, [name]: value } : exp)
        }));
    };
    
    const addEducation = () => {
        setResume(prev => ({ ...prev, education: [...prev.education, { id: `edu-${Date.now()}`, degree: '', school: '', years: '' }] }));
    };

    const removeEducation = (id: string) => {
        setResume(prev => ({ ...prev, education: prev.education.filter(edu => edu.id !== id) }));
    };

    const handleEducationChange = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setResume(prev => ({
            ...prev,
            education: prev.education.map(edu => edu.id === id ? { ...edu, [name]: value } : edu)
        }));
    };
    
    const handleDownloadPdf = async () => {
        if (!previewRef.current) return;
        setLoading(true);
        setExportingMessage('Generating PDF...');
        try {
            const canvas = await html2canvas(previewRef.current, { scale: 3, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            
            // A4 page is 210mm x 297mm. We'll use jsPDF's built-in A4 dimensions.
            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4'
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            
            const canvasAspectRatio = canvasWidth / canvasHeight;

            let renderWidth = pageWidth;
            let renderHeight = renderWidth / canvasAspectRatio;

            // If the rendered height is greater than the page height, scale down.
            if (renderHeight > pageHeight) {
                renderHeight = pageHeight;
                renderWidth = renderHeight * canvasAspectRatio;
            }

            // Center the image on the page
            const xOffset = (pageWidth - renderWidth) / 2;

            pdf.addImage(imgData, 'PNG', xOffset, 0, renderWidth, renderHeight);
            pdf.save(`${(resume.personalInfo.name || 'resume').replace(/ /g, '_')}_Resume.pdf`);
        } catch (error) {
            console.error("Error generating PDF:", error);
        } finally {
            setLoading(false);
            setExportingMessage('');
        }
    };

    const escapeTex = (str: string): string => {
        if (!str) return '';
        return str
            .replace(/&/g, '\\&')
            .replace(/%/g, '\\%')
            .replace(/\$/g, '\\$')
            .replace(/#/g, '\\#')
            .replace(/_/g, '\\_')
            .replace(/{/g, '\\{')
            .replace(/}/g, '\\}')
            .replace(/~/g, '\\textasciitilde{}')
            .replace(/\^/g, '\\textasciicircum{}')
            .replace(/\\/g, '\\textbackslash{}');
    };

    const handleExportTex = () => {
        setLoading(true);
        setExportingMessage('Generating .tex file...');
        const { personalInfo: pi, summary, experience, education, skills, projects } = resume;
        const texString = `
\\documentclass[a4paper,11pt]{article}
\\usepackage{latexsym}
\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage{marvosym}
\\usepackage[usenames,dvipsnames]{xcolor}
\\usepackage{verbatim}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fancyhdr}
\\usepackage[english]{babel}
\\usepackage{tabularx}
\\input{glyphtounicode}

\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\setlength{\\footskip}{4.08003pt}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

\\setlength{\\tabcolsep}{0in}
\\titleformat{\\section}{\\scshape\\raggedright\\large}{}{0em}{}[\\color{black}\\titlerule\\vspace{-5pt}]

\\pdfgentounicode=1

\\newcommand{\\resumeItem}[1]{\\item\\small{#1\\vspace{-2pt}}}
\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & #2 \\\\
      \\textit{\\small#3} & \\textit{\\small #4} \\\\
    \\end{tabular*}\\vspace{-5pt}
}
\\newcommand{\\resumeSubItem}[1]{\\resumeItem{#1}}
\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}
\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

\\begin{document}
\\begin{center}
    {\\Huge \\scshape ${escapeTex(pi.name) || 'Your Name'}} \\\\ \\vspace{1pt}
    \\small ${escapeTex(pi.phone)} \\quad\\href{mailto:${escapeTex(pi.email)}}{\\underline{${escapeTex(pi.email)}}}\\quad\\href{https://linkedin.com/in/${escapeTex(pi.linkedin)}}{\\underline{linkedin.com/in/${escapeTex(pi.linkedin)}}}\\quad ${escapeTex(pi.location)}
\\end{center}

\\section{Summary}
  ${escapeTex(summary)}

\\section{Experience}
  \\resumeSubHeadingListStart
    ${experience.map(exp => `
    \\resumeSubheading
      {${escapeTex(exp.role)}}{${escapeTex(exp.years)}}
      {${escapeTex(exp.company)}}{}
      \\resumeItemListStart
        ${exp.description.split('\n').filter(line => line.trim()).map(line => `\\resumeItem{${escapeTex(line)}}`).join('\n')}
      \\resumeItemListEnd
    `).join('')}
  \\resumeSubHeadingListEnd

\\section{Education}
  \\resumeSubHeadingListStart
    ${education.map(edu => `
    \\resumeSubheading
      {${escapeTex(edu.school)}}{${escapeTex(edu.years)}}
      {${escapeTex(edu.degree)}}{}
    `).join('')}
  \\resumeSubHeadingListEnd

\\section{Skills}
   \\begin{itemize}[leftmargin=0.15in, label={}]
    \\item{\\small \\textbf{Skills:} ${escapeTex(skills)}}
  \\end{itemize}

\\section{Projects}
  \\resumeSubHeadingListStart
  ${projects.split('\n').filter(line => line.trim()).map(line => `\\resumeSubItem{${escapeTex(line)}}`).join('\n')}
  \\resumeSubHeadingListEnd

\\end{document}
`;
        const blob = new Blob([texString], { type: 'text/plain;charset=utf-8' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${(resume.personalInfo.name || 'resume').replace(/ /g, '_')}_Resume.tex`;
        link.click();
        URL.revokeObjectURL(link.href);
        setLoading(false);
        setExportingMessage('');
    };

    const handleCopyJson = () => {
        navigator.clipboard.writeText(JSON.stringify(resume, null, 2));
        setExportingMessage('Copied to clipboard!');
        setTimeout(() => setExportingMessage(''), 2000);
    };

    const handleZoomIn = () => setZoom(prev => Math.min(1, prev + 0.1));
    const handleZoomOut = () => setZoom(prev => Math.max(0.3, prev - 0.1));


    const renderStep = () => {
        switch (step) {
            case 1: // Personal Info
                return (
                    <div>
                        <h3 className="rb-step-title">Personal Information</h3>
                        <div className="rb-grid">
                            <div className="form-group"><label>Full Name</label><input type="text" name="name" value={resume.personalInfo.name} onChange={handlePersonalInfoChange} /></div>
                            <div className="form-group"><label>Job Title</label><input type="text" name="title" value={resume.personalInfo.title} onChange={handlePersonalInfoChange} /></div>
                            <div className="form-group"><label>Email</label><input type="email" name="email" value={resume.personalInfo.email} onChange={handlePersonalInfoChange} /></div>
                            <div className="form-group"><label>Phone</label><input type="text" name="phone" value={resume.personalInfo.phone} onChange={handlePersonalInfoChange} /></div>
                            <div className="form-group"><label>Location</label><input type="text" name="location" value={resume.personalInfo.location} onChange={handlePersonalInfoChange} /></div>
                            <div className="form-group"><label>LinkedIn Username</label><input type="text" name="linkedin" value={resume.personalInfo.linkedin} onChange={handlePersonalInfoChange} placeholder="your-linkedin-username" /></div>
                        </div>
                        <div className="form-group">
                            <label>Profile Image</label>
                            <input type="file" accept="image/*" onChange={handleImageUpload} />
                        </div>
                    </div>
                );
            case 2: // Summary
                return (
                    <div>
                        <h3 className="rb-step-title">Professional Summary</h3>
                        <div className="form-group">
                            <label>Write a short summary about your skills and experience.</label>
                            <textarea name="summary" value={resume.summary} onChange={handleGenericChange} rows={8}></textarea>
                        </div>
                    </div>
                );
            case 3: // Experience
                return (
                    <div>
                        <h3 className="rb-step-title">Work Experience</h3>
                        {resume.experience.map((exp, index) => (
                            <div key={exp.id} className="rb-dynamic-item">
                                <h4>Experience #{index + 1}</h4>
                                <div className="rb-grid">
                                    <div className="form-group"><label>Role</label><input type="text" name="role" value={exp.role} onChange={e => handleExperienceChange(exp.id, e)} /></div>
                                    <div className="form-group"><label>Company</label><input type="text" name="company" value={exp.company} onChange={e => handleExperienceChange(exp.id, e)} /></div>
                                    <div className="form-group"><label>Years</label><input type="text" name="years" value={exp.years} onChange={e => handleExperienceChange(exp.id, e)} placeholder="e.g., 2020 - Present" /></div>
                                </div>
                                <div className="form-group"><label>Description (one point per line)</label><textarea name="description" value={exp.description} onChange={e => handleExperienceChange(exp.id, e)}></textarea></div>
                                <button onClick={() => removeExperience(exp.id)} className="reset-button remove-item-button">Remove</button>
                            </div>
                        ))}
                        <button onClick={addExperience} className="secondary-button">Add Experience</button>
                    </div>
                );
            case 4: // Education
                 return (
                    <div>
                        <h3 className="rb-step-title">Education</h3>
                        {resume.education.map((edu, index) => (
                            <div key={edu.id} className="rb-dynamic-item">
                                <h4>Education #{index + 1}</h4>
                                <div className="rb-grid">
                                    <div className="form-group"><label>School/University</label><input type="text" name="school" value={edu.school} onChange={e => handleEducationChange(edu.id, e)} /></div>
                                    <div className="form-group"><label>Degree/Field of Study</label><input type="text" name="degree" value={edu.degree} onChange={e => handleEducationChange(edu.id, e)} /></div>
                                    <div className="form-group"><label>Years</label><input type="text" name="years" value={edu.years} onChange={e => handleEducationChange(edu.id, e)} placeholder="e.g., 2016 - 2020"/></div>
                                </div>
                                <button onClick={() => removeEducation(edu.id)} className="reset-button remove-item-button">Remove</button>
                            </div>
                        ))}
                        <button onClick={addEducation} className="secondary-button">Add Education</button>
                    </div>
                );
            case 5: // Skills & Projects
                return (
                     <div>
                        <h3 className="rb-step-title">Skills & Projects</h3>
                        <div className="form-group">
                            <label>Skills (comma separated)</label>
                            <textarea name="skills" value={resume.skills} onChange={handleGenericChange} rows={4} placeholder="e.g., React, Node.js, Project Management"></textarea>
                        </div>
                         <div className="form-group">
                            <label>Projects (one project description per line)</label>
                            <textarea name="projects" value={resume.projects} onChange={handleGenericChange} rows={6} placeholder="Project Alpha - Did X, Y, Z..."></textarea>
                        </div>
                    </div>
                );
            case 6: // Template Selection
                return (
                    <div>
                        <h3 className="rb-step-title">Choose a Template</h3>
                        <div className="rb-template-grid">
                            {[...Array(8).keys()].map(i => (
                                <div key={i} className={`rb-template-preview ${selectedTemplate === i ? 'active' : ''}`} onClick={() => setSelectedTemplate(i)}>
                                    <img src={`https://raw.githubusercontent.com/google-gemini/cookbook/main/website/src/assets/propath-tn/T${i+1}.png`} alt={`Template ${i+1}`} />
                                    <span>Template {i + 1}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                );
            case 7: // Review & Export
                return (
                    <div>
                        <h3 className="rb-step-title">Review & Export</h3>
                        <p>Your resume is ready! Use the buttons below to export your resume.</p>
                        <div className="rb-export-buttons">
                            <button className="primary-button" onClick={handleDownloadPdf} disabled={loading}>Download PDF</button>
                            <button className="secondary-button" onClick={handleExportTex} disabled={loading}>Export .tex</button>
                            <button className="secondary-button" onClick={handleCopyJson} disabled={loading}>Copy JSON</button>
                        </div>
                        {loading && <Loader text={exportingMessage} />}
                        {exportingMessage && !loading && <p className="success-message">{exportingMessage}</p>}
                    </div>
                );
            default: return null;
        }
    };

    const renderTemplate = () => {
        const props = { resume, profileImage };
        switch(selectedTemplate) {
            case 0: return <Template1 {...props} />;
            case 1: return <Template2 {...props} />;
            case 2: return <Template3 {...props} />;
            case 3: return <Template4 {...props} />;
            case 4: return <Template5 {...props} />;
            case 5: return <Template6 {...props} />;
            case 6: return <Template7 {...props} />;
            case 7: return <Template8 {...props} />;
            default: return <Template1 {...props} />;
        }
    }

    return (
        <div className="feature-container resume-builder-container animate-fade-in">
            <div className="rb-left-panel">
                 <h2 className="feature-title">Resume Builder</h2>
                {/* Stepper */}
                <div className="rb-stepper">
                    {[...Array(7).keys()].map(i => (
                        <div key={i} className={`rb-step ${step > i + 1 ? 'completed' : ''} ${step === i + 1 ? 'active' : ''}`} onClick={() => setStep(i + 1)}>
                            <div className="rb-step-circle">{step > i+1 ? '✔' : i + 1}</div>
                        </div>
                    ))}
                </div>
                <div className="rb-form-content">
                    {renderStep()}
                </div>
                <div className="rb-nav-buttons">
                    {step > 1 && <button className="secondary-button" onClick={() => setStep(s => s - 1)}>Back</button>}
                    {step < 7 && <button className="primary-button" onClick={() => setStep(s => s + 1)}>Next</button>}
                </div>
            </div>
            <div className="rb-right-panel">
                <div className="rb-preview-header">
                    <h4>Live Preview</h4>
                    <div className="rb-zoom-controls">
                        <button onClick={handleZoomOut} title="Zoom Out">-</button>
                        <span>{Math.round(zoom * 100)}%</span>
                        <button onClick={handleZoomIn} title="Zoom In">+</button>
                    </div>
                </div>
                <div className="rb-preview-wrapper">
                    <div className="rb-preview-area" ref={previewRef} style={{ transform: `scale(${zoom})`}}>
                        {renderTemplate()}
                    </div>
                </div>
            </div>
        </div>
    );
};

type TemplateProps = { resume: IResumeData; profileImage: string | null; };

const Template1 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t1-container">
        <header className="t1-header">
            {profileImage && <img src={profileImage} alt="Profile" className="t1-profile-img"/>}
            <h1 className="t1-name">{resume.personalInfo.name || "Your Name"}</h1>
            <p className="t1-title">{resume.personalInfo.title || "Your Title"}</p>
        </header>
        <div className="t1-main">
            <div className="t1-left">
                <section><h3>Contact</h3><p>{resume.personalInfo.email}</p><p>{resume.personalInfo.phone}</p><p>{resume.personalInfo.location}</p><p>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</p></section>
                <section><h3>Skills</h3><p>{resume.skills}</p></section>
                 <section><h3>Education</h3>{resume.education.map(edu => <div key={edu.id} className="t1-edu-item"><h4>{edu.degree}</h4><p>{edu.school}</p><p>{edu.years}</p></div>)}</section>
            </div>
            <div className="t1-right">
                <section><h3>Summary</h3><p>{resume.summary}</p></section>
                <section><h3>Experience</h3>{resume.experience.map(exp => <div key={exp.id} className="t1-exp-item"><h4>{exp.role} at {exp.company}</h4><span>{exp.years}</span><ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i)=><li key={i}>{item}</li>)}</ul></div>)}</section>
                <section><h3>Projects</h3><ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i)=><li key={i}>{item}</li>)}</ul></section>
            </div>
        </div>
    </div>
);

const Template2 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t2-container">
        <div className="t2-sidebar">
            {profileImage && <img src={profileImage} alt="Profile" className="t2-profile-img"/>}
            <section className="t2-contact">
                <h3>CONTACT</h3>
                <p>{resume.personalInfo.email}</p>
                <p>{resume.personalInfo.phone}</p>
                <p>{resume.personalInfo.location}</p>
                <p>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</p>
            </section>
            <section className="t2-education">
                <h3>EDUCATION</h3>
                {resume.education.map(edu => (
                    <div key={edu.id}>
                        <h4>{edu.degree}</h4>
                        <p>{edu.school}</p>
                        <p>{edu.years}</p>
                    </div>
                ))}
            </section>
            <section className="t2-skills">
                <h3>SKILLS</h3>
                <p>{resume.skills}</p>
            </section>
        </div>
        <div className="t2-main">
            <header className="t2-header">
                <h1>{resume.personalInfo.name || "Your Name"}</h1>
                <h2>{resume.personalInfo.title || "Your Title"}</h2>
            </header>
            <section>
                <h3>SUMMARY</h3>
                <p>{resume.summary}</p>
            </section>
            <section>
                <h3>EXPERIENCE</h3>
                {resume.experience.map(exp => (
                    <div key={exp.id} className="t2-exp-item">
                        <h4>{exp.role} <span>| {exp.company}</span></h4>
                        <p className="t2-years">{exp.years}</p>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                ))}
            </section>
            <section>
                <h3>PROJECTS</h3>
                <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
        </div>
    </div>
);

const Template3 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t3-container">
        <header className="t3-header">
            <div className="t3-header-left">
                <h1>{resume.personalInfo.name || "Your Name"}</h1>
                <p>{resume.personalInfo.title || "Your Title"}</p>
            </div>
            <div className="t3-header-right">
                <p>{resume.personalInfo.email}</p>
                <p>{resume.personalInfo.phone}</p>
                <p>{resume.personalInfo.location}</p>
                <p>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</p>
            </div>
        </header>
        <main className="t3-main">
            <section>
                <h2>Summary</h2>
                <p>{resume.summary}</p>
            </section>
             <section>
                <h2>Experience</h2>
                {resume.experience.map(exp => (
                    <div key={exp.id} className="t3-item">
                        <div className="t3-item-header">
                            <h3>{exp.role}</h3>
                            <span>{exp.years}</span>
                        </div>
                        <p className="t3-company">{exp.company}</p>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                ))}
            </section>
            <div className="t3-columns">
                <section>
                    <h2>Education</h2>
                    {resume.education.map(edu => (
                        <div key={edu.id} className="t3-item">
                            <h3>{edu.degree}</h3>
                            <p>{edu.school} | {edu.years}</p>
                        </div>
                    ))}
                </section>
                <section>
                    <h2>Skills</h2>
                    <p>{resume.skills}</p>
                </section>
            </div>
             <section>
                <h2>Projects</h2>
                <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
        </main>
    </div>
);

const Template4 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t4-container">
        <header className="t4-header">
            {profileImage && <img src={profileImage} alt="Profile" className="t4-profile-img"/>}
            <h1>{resume.personalInfo.name || "Your Name"}</h1>
            <p className="t4-title">{resume.personalInfo.title || "Your Title"}</p>
            <div className="t4-contact">
                <span>{resume.personalInfo.email}</span>
                <span>{resume.personalInfo.phone}</span>
                <span>{resume.personalInfo.location}</span>
                <span>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</span>
            </div>
        </header>
        <main className="t4-main">
            <section>
                <h2 className="t4-section-title">Summary</h2>
                <p>{resume.summary}</p>
            </section>
             <section>
                <h2 className="t4-section-title">Experience</h2>
                {resume.experience.map(exp => (
                    <div key={exp.id} className="t4-exp-item">
                        <div className="t4-exp-header">
                            <h3>{exp.role} <span>at {exp.company}</span></h3>
                            <p>{exp.years}</p>
                        </div>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                ))}
            </section>
             <section>
                <h2 className="t4-section-title">Education</h2>
                {resume.education.map(edu => (
                    <div key={edu.id} className="t4-edu-item">
                        <h3>{edu.degree} - {edu.school}</h3>
                        <p>{edu.years}</p>
                    </div>
                ))}
            </section>
            <div className="t4-footer-sections">
                 <section>
                    <h2 className="t4-section-title">Skills</h2>
                    <p>{resume.skills}</p>
                </section>
                <section>
                    <h2 className="t4-section-title">Projects</h2>
                    <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                </section>
            </div>
        </main>
    </div>
);

const Template5 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t5-container">
        <div className="t5-main">
            <header className="t5-header">
                 <h1>{resume.personalInfo.name || "Your Name"}</h1>
                 <p>{resume.personalInfo.title || "Your Title"}</p>
                 <hr/>
            </header>
            <section>
                <h3>PROFESSIONAL SUMMARY</h3>
                <p>{resume.summary}</p>
            </section>
            <section>
                <h3>WORK EXPERIENCE</h3>
                {resume.experience.map(exp => (
                    <div key={exp.id} className="t5-item">
                        <h4>{exp.role}</h4>
                        <p><strong>{exp.company}</strong> / {exp.years}</p>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                ))}
            </section>
            <section>
                <h3>PROJECTS</h3>
                <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
        </div>
        <div className="t5-sidebar">
            {profileImage && <img src={profileImage} alt="Profile" className="t5-profile-img"/>}
            <section>
                <h3>CONTACT</h3>
                <p>{resume.personalInfo.email}</p>
                <p>{resume.personalInfo.phone}</p>
                <p>{resume.personalInfo.location}</p>
                <p>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</p>
            </section>
            <section>
                <h3>EDUCATION</h3>
                 {resume.education.map(edu => (
                    <div key={edu.id} className="t5-item">
                        <h4>{edu.degree}</h4>
                        <p>{edu.school}</p>
                        <p>{edu.years}</p>
                    </div>
                ))}
            </section>
             <section>
                <h3>SKILLS</h3>
                <p>{resume.skills}</p>
            </section>
        </div>
    </div>
);

const Template6 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t6-container">
        <header className="t6-header">
            <h1>{resume.personalInfo.name || "Your Name"}</h1>
            <p className="t6-contact-info">
                <span>{resume.personalInfo.email}</span> |
                <span>{resume.personalInfo.phone}</span> |
                <span>{resume.personalInfo.location}</span> |
                <span>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</span>
            </p>
            <p className="t6-title">{resume.personalInfo.title || "Your Title"}</p>
        </header>
        <section>
            <h2 className="t6-section-title">SUMMARY</h2>
            <p>{resume.summary}</p>
        </section>
        <section>
            <h2 className="t6-section-title">EXPERIENCE</h2>
            {resume.experience.map(exp => (
                <div key={exp.id} className="t6-exp-item">
                    <div className="t6-item-left">
                        <h3>{exp.company}</h3>
                        <p>{exp.years}</p>
                    </div>
                    <div className="t6-item-right">
                        <h3>{exp.role}</h3>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                </div>
            ))}
        </section>
        <section>
            <h2 className="t6-section-title">EDUCATION</h2>
            {resume.education.map(edu => (
                 <div key={edu.id} className="t6-exp-item">
                    <div className="t6-item-left">
                        <h3>{edu.school}</h3>
                        <p>{edu.years}</p>
                    </div>
                    <div className="t6-item-right">
                        <h3>{edu.degree}</h3>
                    </div>
                </div>
            ))}
        </section>
        <div className="t6-bottom-grid">
            <section>
                <h2 className="t6-section-title">SKILLS</h2>
                <p>{resume.skills}</p>
            </section>
             <section>
                <h2 className="t6-section-title">PROJECTS</h2>
                <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
        </div>
    </div>
);

const Template7 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t7-container">
        <div className="t7-left-col">
            <header className="t7-header">
                {profileImage && <img src={profileImage} alt="Profile" className="t7-profile-img"/>}
                <h1>{resume.personalInfo.name || "Your Name"}</h1>
                <p>{resume.personalInfo.title || "Your Title"}</p>
            </header>
            <section>
                <h3>CONTACT</h3>
                <p>{resume.personalInfo.email}</p>
                <p>{resume.personalInfo.phone}</p>
                <p>{resume.personalInfo.location}</p>
                <p>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</p>
            </section>
            <section>
                <h3>SKILLS</h3>
                <p>{resume.skills}</p>
            </section>
            <section>
                <h3>EDUCATION</h3>
                {resume.education.map(edu => (
                    <div key={edu.id}>
                        <h4>{edu.degree}</h4>
                        <p>{edu.school}</p>
                        <p>{edu.years}</p>
                    </div>
                ))}
            </section>
        </div>
        <div className="t7-right-col">
            <section>
                <h3>SUMMARY</h3>
                <p>{resume.summary}</p>
            </section>
            <section>
                <h3>EXPERIENCE</h3>
                {resume.experience.map(exp => (
                    <div key={exp.id} className="t7-item">
                        <div className="t7-item-header">
                           <h4>{exp.role} <span>- {exp.company}</span></h4>
                           <p>{exp.years}</p>
                        </div>
                        <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                    </div>
                ))}
            </section>
             <section>
                <h3>PROJECTS</h3>
                <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
        </div>
    </div>
);

const Template8 = ({ resume, profileImage }: TemplateProps) => (
    <div className="t8-container">
        <header className="t8-header">
            <div className="t8-header-content">
                <h1>{resume.personalInfo.name || "Your Name"}</h1>
                <p>{resume.personalInfo.title || "Your Title"}</p>
                <div className="t8-contact">
                    <span>{resume.personalInfo.email}</span>
                    <span>{resume.personalInfo.phone}</span>
                    <span>{resume.personalInfo.location}</span>
                    <span>{resume.personalInfo.linkedin && `linkedin.com/in/${resume.personalInfo.linkedin}`}</span>
                </div>
            </div>
            {profileImage && <img src={profileImage} alt="Profile" className="t8-profile-img"/>}
        </header>
        <div className="t8-columns">
            <div className="t8-col-left">
                 <section>
                    <h3>SUMMARY</h3>
                    <p>{resume.summary}</p>
                </section>
                <section>
                    <h3>EXPERIENCE</h3>
                    {resume.experience.map(exp => (
                        <div key={exp.id} className="t8-item">
                            <h4>{exp.role} at {exp.company}</h4>
                            <p className="t8-years">{exp.years}</p>
                            <ul>{exp.description.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                        </div>
                    ))}
                </section>
                 <section>
                    <h3>PROJECTS</h3>
                    <ul>{resume.projects.split('\n').filter(item => item.trim() !== '').map((item, i) => <li key={i}>{item}</li>)}</ul>
                </section>
            </div>
            <div className="t8-col-right">
                <section>
                    <h3>SKILLS</h3>
                    <p>{resume.skills}</p>
                </section>
                 <section>
                    <h3>EDUCATION</h3>
                    {resume.education.map(edu => (
                        <div key={edu.id} className="t8-item">
                            <h4>{edu.degree}</h4>
                            <p>{edu.school}</p>
                            <p className="t8-years">{edu.years}</p>
                        </div>
                    ))}
                </section>
            </div>
        </div>
    </div>
);

// --- END: RESUME BUILDER ---

const RoadmapGenerator = ({ currentUser }: { currentUser: string }) => {
  const [careerGoal, setCareerGoal] = useState("");
  const [roadmap, setRoadmap] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const data = getUserData(currentUser);
    if(data.roadmap) {
        setCareerGoal(data.roadmap.goal);
        setRoadmap(data.roadmap.roadmap);
    }
  }, [currentUser]);

  const handleReset = () => {
    setCareerGoal("");
    setRoadmap("");
    saveUserData(currentUser, 'roadmap', null);
  };

  const handleGenerate = async () => {
    if (!careerGoal.trim()) return;
    setLoading(true);
    setRoadmap("");
    const prompt = `Generate a detailed career roadmap for someone wanting to become a "${careerGoal}". Include sections for:
- Foundational Skills
- Key Technical Skills (with specific technologies)
- Recommended Projects (with brief descriptions)
- Certifications & Learning Resources
- Networking & Job Search Strategies
Format the output in clean, well-structured markdown with headings, lists, and bold text for emphasis.`;
    try {
      const response = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: prompt });
      setRoadmap(response.text);
      saveUserData(currentUser, 'roadmap', { goal: careerGoal, roadmap: response.text });
    } catch (error) {
      console.error(error);
      setRoadmap("Failed to generate roadmap. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="feature-container animate-fade-in">
        <div className="feature-header">
            <h2 className="feature-title">Career Roadmap Generator</h2>
            <button onClick={handleReset} className="reset-button" title="New Roadmap">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                <span>New Roadmap</span>
            </button>
        </div>
      <div className="form-group">
        <label htmlFor="career-goal">Enter Your Desired Career or Role</label>
        <input
          type="text"
          id="career-goal"
          value={careerGoal}
          onChange={(e) => setCareerGoal(e.target.value)}
          placeholder="e.g., Full Stack Developer, UX Designer"
        />
      </div>
      <button className="primary-button" onClick={handleGenerate} disabled={loading || !careerGoal.trim()}>
        {loading ? "Generating..." : "Generate Roadmap"}
      </button>

      {loading && <Loader />}
      {roadmap && (
        <div className={`results-container roadmap-results card ${roadmap ? 'animate-results' : ''}`} dangerouslySetInnerHTML={{ __html: window.marked.parse(roadmap) }}></div>
      )}
    </div>
  );
};

const CoverLetterGenerator = ({ currentUser }: { currentUser: string }) => {
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDesc, setJobDesc] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const data = getUserData(currentUser);
    if(data.coverLetter) {
      setJobTitle(data.coverLetter.jobTitle);
      setCompany(data.coverLetter.company);
      setJobDesc(data.coverLetter.jobDesc);
      setCoverLetter(data.coverLetter.letter);
    }
  }, [currentUser]);

  const handleReset = () => {
    setJobTitle("");
    setCompany("");
    setJobDesc("");
    setCoverLetter("");
    setCopied(false);
    saveUserData(currentUser, 'coverLetter', null);
  };

  const handleGenerate = async () => {
    if (!jobTitle.trim() || !company.trim() || !jobDesc.trim()) return;
    setLoading(true);
    setCoverLetter("");
    setCopied(false);
    const prompt = `Write a professional and compelling cover letter for a "${jobTitle}" position at "${company}". Use the following job description for context. The tone should be enthusiastic but professional. Highlight key skills that would be relevant based on the job description. Do not include placeholder personal info like [Your Name] or [Your Address]. Format the output as plain text.`;
    try {
      const response = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: prompt });
      setCoverLetter(response.text);
      saveUserData(currentUser, 'coverLetter', { jobTitle, company, jobDesc, letter: response.text });
    } catch (error) {
      console.error(error);
      setCoverLetter("Failed to generate cover letter. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(coverLetter);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="feature-container animate-fade-in">
        <div className="feature-header">
            <h2 className="feature-title">Cover Letter Generator</h2>
            <button onClick={handleReset} className="reset-button" title="New Cover Letter">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                <span>New Letter</span>
            </button>
        </div>
      <div className="form-group">
        <label htmlFor="job-title">Job Title</label>
        <input type="text" id="job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g., Software Engineer" />
      </div>
      <div className="form-group">
        <label htmlFor="company-name">Company Name</label>
        <input type="text" id="company-name" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g., Google" />
      </div>
      <div className="form-group">
        <label htmlFor="job-desc">Job Description</label>
        <textarea
          id="job-desc"
          value={jobDesc}
          onChange={(e) => setJobDesc(e.target.value)}
          placeholder="Paste the job description here..."
        ></textarea>
      </div>
      <button className="primary-button" onClick={handleGenerate} disabled={loading || !jobTitle || !company || !jobDesc}>
        {loading ? "Generating..." : "Generate Cover Letter"}
      </button>

      {loading && <Loader />}
      {coverLetter && (
        <div className={`results-container card ${coverLetter ? 'animate-results' : ''}`}>
          <h3>Your Generated Cover Letter</h3>
          <div className="generated-output">{coverLetter}</div>
          <button className="primary-button copy-button" onClick={handleCopy}>
            {copied ? "Copied!" : "Copy to Clipboard"}
          </button>
        </div>
      )}
    </div>
  );
};

const MockInterview = ({ currentUser }: { currentUser: string }) => {
    const [jobTitle, setJobTitle] = useState('');
    const [chat, setChat] = useState<Chat | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [interviewStarted, setInterviewStarted] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const data = getUserData(currentUser);
        if (data.mockInterview && data.mockInterview.history && data.mockInterview.history.length > 0) {
            const { jobTitle: savedJobTitle, history } = data.mockInterview;
            setJobTitle(savedJobTitle);
            setMessages(history);

            const systemInstruction = `You are a friendly but professional hiring manager conducting a mock interview for a "${savedJobTitle}" role. Your goal is to help the user practice.
            1. Start the conversation by introducing yourself and the role, then ask your first question. A good first question is "Tell me about yourself" or "Walk me through your resume."
            2. Ask only ONE question at a time.
            3. Wait for the user's response before asking the next question.
            4. Ask a mix of behavioral, technical, and situational questions relevant to the "${savedJobTitle}" position.
            5. After about 5-6 questions, conclude the interview and provide a summary of constructive feedback. The feedback should be formatted in markdown and include sections for 'Strengths' and 'Areas for Improvement'.
            6. Do not break character. Maintain a professional, encouraging tone throughout.`;

            const resumedChat = ai.chats.create({
                model: "gemini-2.5-flash",
                history: history.map(msg => ({
                    role: msg.role,
                    parts: [{ text: msg.text }]
                })).filter(msg => msg.parts[0].text.trim() !== ''),
                config: { systemInstruction }
            });
            setChat(resumedChat);
            setInterviewStarted(true);
        }
    }, [currentUser]);

    useEffect(() => {
        if (interviewStarted) {
            saveUserData(currentUser, 'mockInterview', { jobTitle, history: messages });
        }
    }, [messages, interviewStarted, jobTitle, currentUser]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);
    
    const handleResetInterview = () => {
        setInterviewStarted(false);
        setMessages([]);
        setJobTitle('');
        setInput('');
        setChat(null);
        saveUserData(currentUser, 'mockInterview', null);
    };

    const startInterview = async () => {
        if (!jobTitle.trim()) return;
        setLoading(true);
        setMessages([]);
        setInterviewStarted(false); // Reset until first message arrives

        const systemInstruction = `You are a friendly but professional hiring manager conducting a mock interview for a "${jobTitle}" role. Your goal is to help the user practice.
        1. Start the conversation by introducing yourself and the role, then ask your first question. A good first question is "Tell me about yourself" or "Walk me through your resume."
        2. Ask only ONE question at a time.
        3. Wait for the user's response before asking the next question.
        4. Ask a mix of behavioral, technical, and situational questions relevant to the "${jobTitle}" position.
        5. After about 5-6 questions, conclude the interview and provide a summary of constructive feedback. The feedback should be formatted in markdown and include sections for 'Strengths' and 'Areas for Improvement'.
        6. Do not break character. Maintain a professional, encouraging tone throughout.`;

        const newChat = ai.chats.create({ model: "gemini-2.5-flash", config: { systemInstruction } });
        setChat(newChat);

        try {
            const result = await newChat.sendMessageStream({ message: "Start the interview." });
            let modelResponse = "";
            setMessages([{ role: "model", text: "" }]);
            setInterviewStarted(true); // Now start the interview
            for await (const chunk of result) {
                modelResponse += chunk.text;
                setMessages((prev) => {
                    const newMessages = [...prev];
                    newMessages[0].text = modelResponse;
                    return newMessages;
                });
            }
        } catch (error) {
            console.error("Error starting interview:", error);
            setMessages([{ role: "model", text: "Sorry, I encountered an error starting the interview. Please try again." }]);
            setInterviewStarted(true);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !chat || loading) return;

        const userMessage: Message = { role: "user", text: input };
        setMessages((prev) => [...prev, userMessage]);
        setInput("");
        setLoading(true);

        try {
            const result = await chat.sendMessageStream({ message: input });
            let modelResponse = "";
            setMessages((prev) => [...prev, { role: "model", text: "" }]);
            for await (const chunk of result) {
                modelResponse += chunk.text;
                setMessages((prev) => {
                    const newMessages = [...prev];
                    newMessages[newMessages.length - 1].text = modelResponse;
                    return newMessages;
                });
            }
        } catch (error) {
            console.error("Error sending message:", error);
            setMessages((prev) => [...prev, { role: "model", text: "Sorry, I encountered an error. Please try again." }]);
        } finally {
            setLoading(false);
        }
    };

    if (!interviewStarted) {
        return (
            <div className="feature-container animate-fade-in">
                <h2 className="feature-title">Mock Interview Simulator</h2>
                <div className="form-group">
                    <label htmlFor="interview-job-title">What role are you interviewing for?</label>
                    <input type="text" id="interview-job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g., Product Manager" />
                </div>
                <button className="primary-button" onClick={startInterview} disabled={loading || !jobTitle.trim()}>
                    {loading ? "Starting..." : "Start Mock Interview"}
                </button>
                 {loading && <Loader />}
            </div>
        );
    }

    return (
        <div className="feature-container animate-fade-in">
            <div className="feature-header">
                <h2 className="feature-title">Mock Interview: {jobTitle}</h2>
                <button onClick={handleResetInterview} className="reset-button" title="Start New Interview">
                     <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                    <span>New Interview</span>
                </button>
            </div>
            <div className="chat-window">
                <div className="chat-messages">
                    {messages.map((msg, index) => (
                        <div key={index} className={`chat-message ${msg.role}`} dangerouslySetInnerHTML={{ __html: window.marked.parse(msg.text) }}></div>
                    ))}
                    {loading && messages[messages.length - 1]?.role === "user" && (
                        <div className="chat-message model"><Loader /></div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
                <form onSubmit={handleSubmit} className="chat-input-form">
                    <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Your answer..." aria-label="Your answer" disabled={loading} />
                    <button type="submit" className="primary-button" disabled={loading || !input.trim()}>
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                        <span>Send Answer</span>
                    </button>
                </form>
            </div>
        </div>
    );
};


const SalaryEstimator = ({ currentUser }: { currentUser: string }) => {
    const [jobTitle, setJobTitle] = useState("");
    const [location, setLocation] = useState("");
    const [experience, setExperience] = useState("Mid-level");
    const [estimate, setEstimate] = useState<ISalaryEstimate | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const data = getUserData(currentUser);
        if (data.salaryEstimate) {
            setJobTitle(data.salaryEstimate.jobTitle);
            setLocation(data.salaryEstimate.location);
            setExperience(data.salaryEstimate.experience);
            setEstimate(data.salaryEstimate.estimate);
        }
    }, [currentUser]);

    const handleReset = () => {
        setJobTitle("");
        setLocation("");
        setExperience("Mid-level");
        setEstimate(null);
        setError("");
        saveUserData(currentUser, 'salaryEstimate', null);
    };

    const handleGenerate = async () => {
        if (!jobTitle.trim() || !location.trim()) return;
        setLoading(true);
        setError("");
        setEstimate(null);

        const schema = {
          type: Type.OBJECT,
          properties: {
            minSalary: { type: Type.NUMBER, description: "Estimated minimum annual salary in USD." },
            maxSalary: { type: Type.NUMBER, description: "Estimated maximum annual salary in USD." },
            medianSalary: { type: Type.NUMBER, description: "Estimated median annual salary in USD." },
            commentary: { type: Type.STRING, description: "A brief commentary on the factors influencing this salary estimate, like demand, location cost of living, etc. Formatted as markdown." }
          },
          required: ["minSalary", "maxSalary", "medianSalary", "commentary"]
        };

        const prompt = `As a career and compensation analyst, estimate the annual salary for a "${jobTitle}" with "${experience}" experience in "${location}". Provide a realistic salary range (minimum and maximum) and a median salary in USD per year. Also, include a brief commentary on the factors influencing this salary. Respond in the requested JSON format.`;

        try {
            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                contents: prompt,
                config: { responseMimeType: "application/json", responseSchema: schema },
            });
            const result = JSON.parse(response.text);
            setEstimate(result);
            saveUserData(currentUser, 'salaryEstimate', { jobTitle, location, experience, estimate: result });
        } catch (err) {
            console.error(err);
            setError("Failed to estimate salary. The AI might be busy. Please try again later.");
        } finally {
            setLoading(false);
        }
    };
    
    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(amount);
    }

    return (
        <div className="feature-container animate-fade-in">
            <div className="feature-header">
                <h2 className="feature-title">Salary Estimator</h2>
                <button onClick={handleReset} className="reset-button" title="New Estimate">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                    <span>New Estimate</span>
                </button>
            </div>
            <div className="form-group">
                <label htmlFor="se-job-title">Job Title</label>
                <input type="text" id="se-job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g., Data Scientist" />
            </div>
            <div className="form-group">
                <label htmlFor="se-location">Location</label>
                <input type="text" id="se-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g., San Francisco, CA" />
            </div>
            <div className="form-group">
                <label htmlFor="se-experience">Experience Level</label>
                <select id="se-experience" value={experience} onChange={(e) => setExperience(e.target.value)}>
                    <option>Entry-level</option>
                    <option>Mid-level</option>
                    <option>Senior-level</option>
                    <option>Lead / Principal</option>
                </select>
            </div>
            <button className="primary-button" onClick={handleGenerate} disabled={loading || !jobTitle || !location}>
                {loading ? "Estimating..." : "Estimate Salary"}
            </button>

            {loading && <Loader />}
            {error && <p className="error-message">{error}</p>}
            
            {estimate && (
                <div className={`results-container card ${estimate ? 'animate-results' : ''}`}>
                    <h3>Salary Estimate for a {jobTitle}</h3>
                    <div className="salary-results">
                         <div className="salary-figure">
                            <span>{formatCurrency(estimate.medianSalary)} / year</span>
                            <p>Median Salary</p>
                        </div>
                        <div className="salary-range">
                            <div className="salary-figure-small">
                                <span>{formatCurrency(estimate.minSalary)}</span>
                                <p>Minimum</p>
                            </div>
                            <div className="salary-figure-small">
                                <span>{formatCurrency(estimate.maxSalary)}</span>
                                <p>Maximum</p>
                            </div>
                        </div>
                    </div>
                     <div className="card feedback-section">
                        <h4>Commentary</h4>
                        <div dangerouslySetInnerHTML={{ __html: window.marked.parse(estimate.commentary) }}></div>
                    </div>
                </div>
            )}
        </div>
    );
};

const HistoryViewer = ({ currentUser, setActiveFeature }: { currentUser: string, setActiveFeature: (feature: Feature) => void }) => {
    const [userData, setUserData] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const data = getUserData(currentUser);
        setUserData(data);
        setLoading(false);
    }, [currentUser]);

    if (loading) {
        return <Loader />;
    }
    
    const hasHistory = userData && (
        (userData.careerChatHistory && userData.careerChatHistory.length > 0) ||
        (userData.resumeAnalysis && userData.resumeAnalysis.analysis) ||
        (userData.roadmap && userData.roadmap.roadmap) ||
        (userData.coverLetter && userData.coverLetter.letter) ||
        (userData.mockInterview && userData.mockInterview.history && userData.mockInterview.history.length > 0) ||
        (userData.salaryEstimate && userData.salaryEstimate.estimate) ||
        (userData.resumeBuilder && userData.resumeBuilder.resume)
    );

    return (
        <div className="feature-container animate-fade-in history-container">
            <h2 className="feature-title">Your Activity History</h2>
            {!hasHistory ? (
                <div className="card no-history">
                    <h3>No Activity Yet</h3>
                    <p>Your interactions with ProPath will be saved here. Try analyzing a resume or generating a roadmap to get started!</p>
                </div>
            ) : (
                <div className="history-grid">
                    {userData.resumeBuilder && userData.resumeBuilder.resume?.personalInfo.name && (
                        <div className="card history-card" onClick={() => setActiveFeature('ResumeBuilder')}>
                            <h4>Resume Builder</h4>
                            <p>In-progress resume for <strong>{userData.resumeBuilder.resume.personalInfo.name}</strong></p>
                            <span>Continue Building &rarr;</span>
                        </div>
                    )}
                     {userData.careerChatHistory && userData.careerChatHistory.length > 0 && (
                        <div className="card history-card" onClick={() => setActiveFeature('Chat')}>
                            <h4>Career Q&A Chat</h4>
                            <p>You have a conversation with {userData.careerChatHistory.length} messages.</p>
                            <span>View Chat &rarr;</span>
                        </div>
                    )}
                    {userData.resumeAnalysis && userData.resumeAnalysis.analysis && (
                        <div className="card history-card" onClick={() => setActiveFeature('Resume')}>
                            <h4>Resume Analysis</h4>
                            <p>Overall Score: <strong>{userData.resumeAnalysis.analysis.overallScore}</strong></p>
                            <span>View Full Analysis &rarr;</span>
                        </div>
                    )}
                    {userData.roadmap && userData.roadmap.roadmap && (
                        <div className="card history-card" onClick={() => setActiveFeature('Roadmap')}>
                            <h4>Career Roadmap</h4>
                            <p>Generated for: <strong>{userData.roadmap.goal}</strong></p>
                            <span>View Roadmap &rarr;</span>
                        </div>
                    )}
                    {userData.coverLetter && userData.coverLetter.letter && (
                        <div className="card history-card" onClick={() => setActiveFeature('CoverLetter')}>
                            <h4>Cover Letter</h4>
                            <p>For <strong>{userData.coverLetter.jobTitle}</strong> at <strong>{userData.coverLetter.company}</strong></p>
                            <span>View Letter &rarr;</span>
                        </div>
                    )}
                    {userData.mockInterview && userData.mockInterview.history && userData.mockInterview.history.length > 0 && (
                         <div className="card history-card" onClick={() => setActiveFeature('Interview')}>
                            <h4>Mock Interview</h4>
                            <p>Practice for: <strong>{userData.mockInterview.jobTitle}</strong></p>
                            <span>Continue Interview &rarr;</span>
                        </div>
                    )}
                    {userData.salaryEstimate && userData.salaryEstimate.estimate && (
                        <div className="card history-card" onClick={() => setActiveFeature('Salary')}>
                            <h4>Salary Estimate</h4>
                            <p>For <strong>{userData.salaryEstimate.jobTitle}</strong> in <strong>{userData.salaryEstimate.location}</strong></p>
                            <span>View Estimate &rarr;</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const ProfilePage = ({ currentUser }: { currentUser: string }) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isGoogleUser, setIsGoogleUser] = useState(false);
    const [stats, setStats] = useState({
        chats: 0,
        resumes: 0,
        roadmaps: 0,
        coverLetters: 0,
        interviews: 0,
        salaries: 0,
        builtResumes: 0,
    });

    useEffect(() => {
        const allData = getAllData();
        const user = allData.users[currentUser];
        const data = getUserData(currentUser);

        if (user && user.password === '__GOOGLE_AUTH__') {
            setIsGoogleUser(true);
        }

        setStats({
            chats: data.careerChatHistory?.length || 0,
            resumes: data.resumeAnalysis ? 1 : 0,
            roadmaps: data.roadmap ? 1 : 0,
            coverLetters: data.coverLetter ? 1 : 0,
            interviews: data.mockInterview ? 1 : 0,
            salaries: data.salaryEstimate ? 1 : 0,
            builtResumes: data.resumeBuilder ? 1 : 0,
        });
    }, [currentUser]);

    const handleChangePassword = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        if (newPassword !== confirmPassword) {
            setError('New passwords do not match.');
            return;
        }
        if (newPassword.length < 4) { // Basic validation
             setError('Password must be at least 4 characters long.');
             return;
        }

        const allData = getAllData();
        const user = allData.users[currentUser];

        if (user && user.password === currentPassword) {
            allData.users[currentUser].password = newPassword;
            saveData(allData);
            setSuccess('Password updated successfully!');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } else {
            setError('Incorrect current password.');
        }
    };

    return (
        <div className="feature-container animate-fade-in profile-container">
            <h2 className="feature-title">Your Profile</h2>
            
            <div className="profile-card">
                <div className="profile-header">
                    <div className="user-avatar-large">{currentUser.charAt(0).toUpperCase()}</div>
                    <h3>{currentUser}</h3>
                </div>

                <h4>Usage Statistics</h4>
                <div className="profile-stats-grid">
                    <div className="stat-card"><span>{stats.chats}</span><p>Chat Messages</p></div>
                    <div className="stat-card"><span>{stats.resumes}</span><p>Resumes Analyzed</p></div>
                     <div className="stat-card"><span>{stats.builtResumes}</span><p>Resumes Built</p></div>
                    <div className="stat-card"><span>{stats.roadmaps}</span><p>Roadmaps</p></div>
                    <div className="stat-card"><span>{stats.coverLetters}</span><p>Cover Letters</p></div>
                    <div className="stat-card"><span>{stats.interviews}</span><p>Mock Interviews</p></div>
                    <div className="stat-card"><span>{stats.salaries}</span><p>Salary Estimates</p></div>
                </div>
            </div>

            <div className="profile-card">
                <h4>Change Password</h4>
                 {isGoogleUser ? (
                    <div className="google-user-notice">
                        <p>You are signed in with Google. Password management is handled by your Google account.</p>
                    </div>
                ) : (
                    <form onSubmit={handleChangePassword} className="password-change-form">
                        {error && <p className="error-message">{error}</p>}
                        {success && <p className="success-message">{success}</p>}
                        <div className="form-group">
                            <label htmlFor="current-password">Current Password</label>
                            <input type="password" id="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="new-password">New Password</label>
                            <input type="password" id="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="confirm-password">Confirm New Password</label>
                            <input type="password" id="confirm-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
                        </div>
                        <button type="submit" className="primary-button">Update Password</button>
                    </form>
                )}
            </div>
        </div>
    );
};

const GoogleSignInModal = ({ onConfirm, onCancel }: { onConfirm: (username: string) => void, onCancel: () => void }) => {
    const [view, setView] = useState<'picker' | 'input'>('picker');
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');

    const simulatedAccount = "alex.doe@gmail.com";

    const handleEmailSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!email.trim() || !email.includes('@')) {
            setError('Please enter a valid email.');
            return;
        }
        const derivedUsername = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        if (!derivedUsername) {
            setError('Please enter a valid email.');
            return;
        }
        onConfirm(derivedUsername);
    };
    
    const selectSimulatedAccount = () => {
        const namePart = simulatedAccount.split('@')[0].replace('.', '').toLowerCase();
        onConfirm(namePart);
    }
    
    return (
        <div className="modal-backdrop" onClick={onCancel}>
            <div className="modal-content google-modal" onClick={(e) => e.stopPropagation()}>
                <button className="modal-close" onClick={onCancel} aria-label="Close modal">&times;</button>
                <div className="auth-header">
                     <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true"><path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.82l-7.11-5.52c-2.17 1.46-4.94 2.32-8.78 2.32-6.76 0-12.47-4.55-14.51-10.61H2.26v5.7C6.22 42.42 14.47 48 24 48z"/><path fill="#FBBC05" d="M9.49 28.19c-.4-1.18-.63-2.45-.63-3.79s.23-2.61.63-3.79V14.9H2.26C.82 17.8.01 20.84.01 24.4s.81 6.6 2.25 9.5l7.23-5.71z"/><path fill="#EA4335" d="M24 9.42c3.52 0 6.62 1.22 9.09 3.61l6.29-6.29C35.91 2.25 30.47 0 24 0 14.47 0 6.22 5.58 2.26 14.9l7.23 5.71C11.53 14.97 17.24 9.42 24 9.42z"/></svg>
                    <h3>{ view === 'picker' ? "Choose an account" : "Sign in" }</h3>
                    <p>to continue to ProPath</p>
                </div>
                
                { view === 'picker' ? (
                    <div className="google-account-list">
                        <div className="google-account" onClick={selectSimulatedAccount}>
                            <div className="google-avatar">{simulatedAccount.charAt(0).toUpperCase()}</div>
                            <div className="google-account-info">
                                <strong>Alex Doe</strong>
                                <span>{simulatedAccount}</span>
                            </div>
                        </div>
                         <div className="google-account" onClick={() => { setView('input'); setError(''); }}>
                            <div className="google-avatar">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                            </div>
                            <div className="google-account-info">
                                <strong>Use another account</strong>
                            </div>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleEmailSubmit} className="google-input-form">
                        <div className="google-form-group">
                            <input
                                type="email"
                                id="google-email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder=" "
                                autoFocus
                                required
                                aria-invalid={!!error}
                                aria-describedby="google-email-error"
                            />
                             <label htmlFor="google-email">Email or phone</label>
                        </div>
                        {error && <p id="google-email-error" className="input-error-message">{error}</p>}
                        
                        <a href="#" className="google-link" onClick={e => e.preventDefault()}>Forgot email?</a>
                        
                        <p className="modal-info">Not your computer? Use a private window to sign in. For this simulation, any valid email format will work.</p>

                        <div className="modal-actions">
                             <a href="#" className="google-link create-account-link" onClick={e => e.preventDefault()}>Create account</a>
                             <button type="submit" className="primary-button">Next</button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};


const Auth = ({ onLoginSuccess }: { onLoginSuccess: (username: string) => void }) => {
    const [isLoginView, setIsLoginView] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [showGoogleModal, setShowGoogleModal] = useState(false);

    const GoogleIcon = () => (
        <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
            <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.82l-7.11-5.52c-2.17 1.46-4.94 2.32-8.78 2.32-6.76 0-12.47-4.55-14.51-10.61H2.26v5.7C6.22 42.42 14.47 48 24 48z"/>
            <path fill="#FBBC05" d="M9.49 28.19c-.4-1.18-.63-2.45-.63-3.79s.23-2.61.63-3.79V14.9H2.26C.82 17.8.01 20.84.01 24.4s.81 6.6 2.25 9.5l7.23-5.71z"/>
            <path fill="#EA4335" d="M24 9.42c3.52 0 6.62 1.22 9.09 3.61l6.29-6.29C35.91 2.25 30.47 0 24 0 14.47 0 6.22 5.58 2.26 14.9l7.23 5.71C11.53 14.97 17.24 9.42 24 9.42z"/>
        </svg>
    );

    const handleGoogleSignIn = () => {
        setError('');
        setShowGoogleModal(true);
    };

    const handleGoogleLoginAttempt = (googleUsername: string) => {
        setError('');
        const normalizedUsername = googleUsername.trim().toLowerCase();
        const allData = getAllData();

        if (allData.users[normalizedUsername]) {
            // User exists. Check if it's a Google account.
            if (allData.users[normalizedUsername].password === '__GOOGLE_AUTH__') {
                // Correct Google user, log them in.
                setShowGoogleModal(false);
                onLoginSuccess(normalizedUsername);
            } else {
                // User exists but with a password. Show error.
                setError(`'${normalizedUsername}' is already registered. Please log in with your username and password.`);
                setShowGoogleModal(false);
            }
        } else {
            // New user via Google. Create account.
            allData.users[normalizedUsername] = { password: '__GOOGLE_AUTH__' }; // Special identifier
            saveData(allData);
            setShowGoogleModal(false);
            onLoginSuccess(normalizedUsername);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const normalizedUsername = username.trim().toLowerCase();
        if (!normalizedUsername || !password.trim()) {
            setError('Username and password are required.');
            return;
        }

        const { users } = getAllData();

        if (isLoginView) {
            if (users[normalizedUsername] && users[normalizedUsername].password === '__GOOGLE_AUTH__') {
                 setError('This account was created using Google Sign-In. Please use the "Continue with Google" option.');
                return;
            }
            if (users[normalizedUsername] && users[normalizedUsername].password === password) {
                onLoginSuccess(normalizedUsername);
            } else {
                setError('Invalid username or password.');
            }
        } else { // Signup view
            if (users[normalizedUsername]) {
                setError('Username already exists. Please choose another.');
            } else {
                const allData = getAllData();
                allData.users[normalizedUsername] = { password };
                saveData(allData);
                onLoginSuccess(normalizedUsername);
            }
        }
    };

    return (
        <div className="auth-container">
            {showGoogleModal && <GoogleSignInModal onConfirm={handleGoogleLoginAttempt} onCancel={() => setShowGoogleModal(false)} />}
            <div className="auth-card animate-fade-in">
                <div className="auth-header">
                    <img src="https://www.gstatic.com/images/branding/product/2x/gemini_48dp.png" alt="logo" style={{width: 40, height: 40, marginBottom: '1rem'}}/>
                    <h1>Welcome to ProPath</h1>
                    <p>Your AI Career Coach Agent</p>
                </div>
                
                {error && <p className="error-message">{error}</p>}
                
                <button type="button" className="secondary-button google-button" onClick={handleGoogleSignIn}>
                    <GoogleIcon />
                    <span>Continue with Google</span>
                </button>
                
                <div className="separator"><span>OR</span></div>
                
                <form onSubmit={handleSubmit} className="auth-form">
                    <div className="form-group">
                        <label htmlFor="username">Username</label>
                        <input type="text" id="username" value={username} onChange={e => setUsername(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="password">Password</label>
                        <input type="password" id="password" value={password} onChange={e => setPassword(e.target.value)} required />
                    </div>
                    <button type="submit" className="primary-button">{isLoginView ? 'Login' : 'Sign Up'}</button>
                </form>
                <div className="auth-toggle">
                    <p>
                        {isLoginView ? "Don't have an account?" : "Already have an account?"}
                        <button onClick={() => { setIsLoginView(!isLoginView); setError(''); }}>
                            {isLoginView ? 'Sign Up' : 'Login'}
                        </button>
                    </p>
                </div>
            </div>
        </div>
    );
}

const App = () => {
  const [activeFeature, setActiveFeature] = useState<Feature>("History");
  const [currentUser, setCurrentUser] = useState<string | null>(() => localStorage.getItem('propath_currentUser'));
  const [theme, setTheme] = useState<'light' | 'dark'>(
    () => (localStorage.getItem('propath_theme') as 'light' | 'dark') || 'light'
  );

  useEffect(() => {
    document.body.className = '';
    if (theme === 'dark') {
      document.body.classList.add('dark-mode');
    }
    localStorage.setItem('propath_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
  };

  const handleLogin = (username: string) => {
      localStorage.setItem('propath_currentUser', username);
      setCurrentUser(username);
  };
  
  const handleLogout = () => {
      localStorage.removeItem('propath_currentUser');
      setCurrentUser(null);
      setActiveFeature('History');
  };

  const renderFeature = () => {
    if (!currentUser) return null;
    switch (activeFeature) {
      case "History":
        return <HistoryViewer currentUser={currentUser} setActiveFeature={setActiveFeature} />;
      case "Chat":
        return <CareerChat currentUser={currentUser} />;
      case "Resume":
        return <ResumeAnalyzer currentUser={currentUser} />;
      case "ResumeBuilder":
        return <ResumeBuilder currentUser={currentUser} />;
      case "Roadmap":
        return <RoadmapGenerator currentUser={currentUser} />;
      case "CoverLetter":
        return <CoverLetterGenerator currentUser={currentUser} />;
      case "Interview":
        return <MockInterview currentUser={currentUser} />;
      case "Salary":
        return <SalaryEstimator currentUser={currentUser} />;
       case "Profile":
        return <ProfilePage currentUser={currentUser} />;
      default:
        return <HistoryViewer currentUser={currentUser} setActiveFeature={setActiveFeature} />;
    }
  };
  
  if (!currentUser) {
      return <Auth onLoginSuccess={handleLogin} />
  }

  return (
    <div className="app-container">
      <nav className="sidebar">
        <div>
            <div className="sidebar-header">
              <h1>ProPath</h1>
              <span className="sidebar-subtitle">AI Career Coach Agent</span>
            </div>
            <div className="sidebar-nav">
               <button onClick={() => setActiveFeature("History")} className={`nav-button ${activeFeature === "History" ? "active" : ""}`}>
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                <span>History</span>
              </button>
              <button onClick={() => setActiveFeature("Chat")} className={`nav-button ${activeFeature === "Chat" ? "active" : ""}`}>
                <svg viewBox="0 0 24 24" width="24" height="24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                <span>Career Chat</span>
              </button>
               <button onClick={() => setActiveFeature("ResumeBuilder")} className={`nav-button ${activeFeature === "ResumeBuilder" ? "active" : ""}`}>
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><line x1="10" y1="9" x2="8" y2="9"></line></svg>
                <span>Resume Builder</span>
              </button>
              <button onClick={() => setActiveFeature("Resume")} className={`nav-button ${activeFeature === "Resume" ? "active" : ""}`}>
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                <span>Resume Analyzer</span>
              </button>
              <button onClick={() => setActiveFeature("Roadmap")} className={`nav-button ${activeFeature === "Roadmap" ? "active" : ""}`}>
                 <svg viewBox="0 0 24 24" width="24" height="24"><path d="M21.5 12c0-5.25-4.25-9.5-9.5-9.5S2.5 6.75 2.5 12s4.25 9.5 9.5 9.5s9.5-4.25 9.5-9.5z"></path><path d="m9.5 14.5-2-2"></path><path d="m16.5 9.5-5 5"></path><path d="m14.5 9.5-2 2"></path></svg>
                <span>Roadmap Generator</span>
              </button>
              <button onClick={() => setActiveFeature("CoverLetter")} className={`nav-button ${activeFeature === "CoverLetter" ? "active" : ""}`}>
                <svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                <span>Cover Letter</span>
              </button>
              <button onClick={() => setActiveFeature("Interview")} className={`nav-button ${activeFeature === "Interview" ? "active" : ""}`}>
                 <svg viewBox="0 0 24 24" width="24" height="24"><path d="M17 11.5a5 5 0 0 1-10 0" /><path d="M12 16.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" /><path d="M4.05 13.9a8.995 8.995 0 0 1 15.9 0" /><path d="M7 11.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" /><path d="M17 11.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" /></svg>
                <span>Mock Interview</span>
              </button>
              <button onClick={() => setActiveFeature("Salary")} className={`nav-button ${activeFeature === "Salary" ? "active" : ""}`}>
                <svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" /><path d="M12.5 11.5h-1V10h1v1.5zm-1 2h1V15h-1v-1.5zM12.5 8H11v1.5h1.5V8z" /><path d="M15.09 12.83l.71-.71c.39-.39.39-1.02 0-1.41l-.71-.71a.996.996 0 0 0-1.41 0l-.71.71c-.39.39-.39 1.02 0 1.41l.71.71c.39.39 1.03.39 1.41 0zM8.91 12.83l.71-.71c.39-.39.39-1.02 0-1.41l-.71-.71a.996.996 0 0 0-1.41 0l-.71.71c-.39.39-.39 1.02 0 1.41l.71.71c.39.39 1.03.39 1.41 0z" /></svg>
                <span>Salary Estimator</span>
              </button>
            </div>
        </div>
        <div className="sidebar-footer">
            <button className="user-profile" onClick={() => setActiveFeature('Profile')}>
                <div className="user-avatar">{currentUser.charAt(0).toUpperCase()}</div>
                <span>Welcome, {currentUser}</span>
            </button>
             <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>
              {theme === 'light' ? (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
              )}
              <span>{theme === 'light' ? 'Dark' : 'Light'} Mode</span>
            </button>
            <button className="logout-button" onClick={handleLogout}>
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                <span>Logout</span>
            </button>
        </div>
      </nav>
      <main className="main-content" key={`${currentUser}-${activeFeature}`}>{renderFeature()}</main>
    </div>
  );
};

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
root.render(<App />);
