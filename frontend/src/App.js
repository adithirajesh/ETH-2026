import React, { useState, useEffect } from 'react';
import { apiGet, apiPost } from "./api"; // ✅ FIXED: relative import
import { 
  Sun, Moon, Activity, Lock, Plus, 
  LayoutDashboard, Stethoscope, FlaskConical, 
  Trophy, AlertCircle, ChevronRight, Upload, 
  FileText, Loader, PlusCircle, LogOut, Server, Code, Terminal 
} from 'lucide-react';
import './App.css';

// --- PDF Library Imports ---
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';

// Use strict version 3.11.174 to avoid worker mismatch errors
GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;

// --- Constants ---
const HEALTH_METRICS = [
  { id: 'hr', label: 'Heart Rate', unit: 'BPM' },
  { id: 'steps', label: 'Steps', unit: 'count' },
  { id: 'spo2', label: 'Blood Oxygen', unit: '%' },
  { id: 'bp_sys', label: 'Blood Pressure', unit: 'mmHg' },
];

const MOCK_TRIALS = [
  { id: 1, title: 'Type 2 Diabetes Prevention', sponsor: 'Pfizer', match: 98, pay: '$500' },
  { id: 2, title: 'Sleep Rhythm Study', sponsor: 'Oxford University', match: 85, pay: '$120' },
  { id: 3, title: 'High Altitude Training', sponsor: 'Red Bull Health', match: 42, pay: 'Product' },
];

function App() {
  // --- State ---
  const [theme, setTheme] = useState('dark');
  const [walletAddress, setWalletAddress] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Data State
  const [healthData, setHealthData] = useState([
    { id: 1, type: 'Heart Rate', value: '72', unit: 'BPM', timestamp: '10:30 AM' },
    { id: 2, type: 'Steps', value: '4,502', unit: 'count', timestamp: '12:15 PM' }
  ]);
  const [loadingChain, setLoadingChain] = useState(false);

  const [conditions, setConditions] = useState(['Seasonal Allergies', 'Vitamin D Deficiency']);
  const [newCondition, setNewCondition] = useState('');

  // AI State
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null); 
  const [uploadError, setUploadError] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');

  // Form State
  const [selectedMetric, setSelectedMetric] = useState(HEALTH_METRICS[0].id);
  const [inputValue, setInputValue] = useState('');

  // --- Effects ---
  useEffect(() => {
    document.documentElement.setAttribute('data-mode', theme);
  }, [theme]);

  /**
   * ✅ Step 4: Load chain-backed records from backend whenever wallet connects/changes.
   * Why here?
   * - walletAddress is only known after MetaMask connect
   * - we want to load the user’s records once and store in state
   * - keeps side-effects out of render functions
   */
  useEffect(() => {
    if (!walletAddress) return;

    let cancelled = false;

    const loadFromBackend = async () => {
      setLoadingChain(true);
      try {
        const res = await apiGet(`/get/${walletAddress}`);
        if (cancelled) return;

        // NOTE: This mapping assumes backend returns { credentials: [...] }
        const creds = res?.credentials || [];

        const mapped = creds.map((c, idx) => ({
          id: `${c.timestamp}-${idx}`,
          type: c.dataSource || "On-chain Record",
          value: c.datahash ? `${String(c.datahash).slice(0, 10)}...` : "N/A",
          unit: "",
          timestamp: c.timestamp
            ? new Date(Number(c.timestamp) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : "",
          status: c.verified ? "VERIFIED" : "UNVERIFIED",
        }));

        // Replace the list with backend data (or keep empty if none)
        setHealthData(mapped.length ? mapped : []);
      } catch (err) {
        console.error("Failed to load /get/:address from backend:", err);
        // Optional: keep existing demo data if fetch fails
      } finally {
        if (!cancelled) setLoadingChain(false);
      }
    };

    loadFromBackend();

    return () => {
      cancelled = true;
    };
  }, [walletAddress]);

  // --- Handlers ---
  const connectWallet = async () => {
    if (window.ethereum) {
      try {
        await window.ethereum.request({
          method: "wallet_requestPermissions",
          params: [{ eth_accounts: {} }]
        });
        const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
        setWalletAddress(accounts[0]);
      } catch (error) { 
        console.error(error); 
      }
    } else {
      alert("Please install MetaMask!");
    }
  };

  const disconnectWallet = () => {
    setWalletAddress(null);
    setActiveTab('dashboard');
  };

  const handleMetricSubmit = async (e) => {
    e.preventDefault();
    if (!inputValue || !walletAddress) return;

    const metricInfo = HEALTH_METRICS.find(m => m.id === selectedMetric);

    // payload to backend
    const payload = {
      metricId: selectedMetric,
      metricName: metricInfo.label,
      value: inputValue,
      unit: metricInfo.unit,
      timestamp: Date.now()
    };

    // optimistic UI update
    const tempId = Date.now();
    const newEntry = {
      id: tempId,
      type: metricInfo.label,
      value: inputValue,
      unit: metricInfo.unit,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: "SENDING"
    };

    setHealthData(prev => [newEntry, ...prev]);
    setInputValue("");

    try {
      const res = await apiPost("/submit", {
        address: walletAddress,
        data: payload
      });

      setHealthData(prev =>
        prev.map(item =>
          item.id === tempId
            ? { ...item, status: "SUBMITTED", txHash: res?.txHash }
            : item
        )
      );

      // Optional: refresh list from backend after submit
      // (uncomment if you want auto-refresh)
      // const fresh = await apiGet(`/get/${walletAddress}`);
      // const creds = fresh?.credentials || [];
      // ...
    } catch (err) {
      setHealthData(prev =>
        prev.map(item =>
          item.id === tempId
            ? { ...item, status: "FAILED" }
            : item
        )
      );
      alert("Submit failed: " + err.message);
    }
  };

  const handleAddCondition = (e) => {
    e.preventDefault();
    if(newCondition) {
      setConditions([...conditions, newCondition]);
      setNewCondition('');
    }
  };

  const handleAddAiCondition = () => {
    if (aiResult && aiResult.condition) {
      setConditions([...conditions, aiResult.condition]);
      setAiResult(null); 
      setUploadedFileName('');
    }
  };

  // --- PDF & Image Logic ---
  const convertImageToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
    });
  };

  const convertPdfToBase64 = async (file) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      await page.render({ canvasContext: context, viewport: viewport }).promise;
      return canvas.toDataURL('image/png');
    } catch (e) {
      console.error("PDF Processing Error:", e);
      throw new Error("Could not process PDF. Please try a JPG/PNG instead.");
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!process.env.REACT_APP_OPENAI_API_KEY) {
      setUploadError("Missing API Key. Check your .env file.");
      return;
    }

    setAnalyzing(true);
    setUploadError('');
    setAiResult(null);
    setUploadedFileName(file.name);

    try {
      let base64Image = '';
      if (file.type === 'application/pdf') {
        base64Image = await convertPdfToBase64(file);
      } else {
        base64Image = await convertImageToBase64(file);
      }

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.REACT_APP_OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            {
              role: "user",
              content: [
                { 
                  type: "text", 
                  text: "Analyze this medical document. Identify the primary medical condition or diagnosis. Also provide 3 key bullet points of advice. RETURN JSON ONLY in this format: { \"condition\": \"Name of Condition\", \"advice\": \"Bullet point 1... Bullet point 2...\" }" 
                },
                { 
                  type: "image_url", 
                  image_url: { url: base64Image } 
                }
              ]
            },
          ],
          max_tokens: 400
        })
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error.message);

      let cleanText = data.choices[0].message.content;
      cleanText = cleanText.replace(/```json/g, '').replace(/```/g, '').trim();
      const content = JSON.parse(cleanText);
      setAiResult(content);

    } catch (error) {
      setUploadError(error.message || "Failed to analyze document.");
    } finally {
      setAnalyzing(false);
    }
  };

  // --- Components ---
  const renderDashboard = () => (
    <div className="grid-layout">
      <section>
        <div className="card">
          <div style={{display:'flex', alignItems:'center', gap:'10px', marginBottom:'20px'}}>
            <Plus size={20} color="var(--accent-color)" />
            <h2>Submit Vitals</h2>
          </div>
          <form onSubmit={handleMetricSubmit}>
            <div className="form-group" style={{marginBottom:'1rem'}}>
              <label style={{display:'block', marginBottom:'0.5rem', fontSize:'0.85rem'}}>Metric Type</label>
              <select className="select" value={selectedMetric} onChange={(e) => setSelectedMetric(e.target.value)}>
                {HEALTH_METRICS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <div className="form-group" style={{marginBottom:'1rem'}}>
              <label style={{display:'block', marginBottom:'0.5rem', fontSize:'0.85rem'}}>Value</label>
              <input type="number" className="input" placeholder="0.00" value={inputValue} onChange={(e) => setInputValue(e.target.value)} />
            </div>
            <button type="submit" className="primary-btn filled" style={{width: '100%'}}>Encipher & Submit</button>
          </form>
        </div>
      </section>

      <section>
        <div className="card">
          <div style={{display:'flex', justifyContent:'space-between', marginBottom:'20px'}}>
            <h2>Recent Insights</h2>
            <span style={{fontSize:'0.8rem', color:'var(--color-text-muted)'}}>
              {loadingChain ? "Loading..." : `${healthData.length} records`}
            </span>
          </div>
          <div className="data-list">
            {healthData.map((data) => (
              <div key={data.id} className="metric-item">
                <div>
                  <div style={{fontWeight: '600'}}>{data.type}</div>
                  <div style={{fontSize: '0.8rem', color: 'var(--color-text-muted)'}}>{data.timestamp}</div>
                </div>
                <div style={{textAlign: 'right'}}>
                  <div style={{fontWeight: '700'}}>{data.value} {data.unit}</div>
                  <span className="badge match" style={{fontSize:'0.6rem'}}>
                    {data.status || "LOCAL"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );

  const renderHealthCentre = () => (
    <div className="grid-layout">
      <section>
        <div className="card">
          <div style={{display:'flex', alignItems:'center', gap:'10px', marginBottom:'15px'}}>
            <FileText size={20} color="var(--accent-color)" />
            <h2>Medical Doc Analyzer</h2>
          </div>

          {!aiResult && (
            <div style={{border: '2px dashed var(--color-border)', borderRadius: '12px', padding: '30px', textAlign: 'center', cursor: 'pointer', position: 'relative', background: 'var(--bg-body)'}}>
              <input type="file" accept="image/*,application/pdf" onChange={handleFileUpload} style={{position:'absolute', top:0, left:0, width:'100%', height:'100%', opacity:0, cursor:'pointer'}} />
              {analyzing ? (
                <div style={{display:'flex', flexDirection:'column', alignItems:'center', gap:'10px'}}>
                  <Loader className="spin" size={24} color="var(--accent-color)" />
                  <span style={{fontSize:'0.9rem'}}>Reading Document...</span>
                  {uploadedFileName && <span style={{fontSize:'0.75rem', color:'var(--color-text-muted)'}}>{uploadedFileName}</span>}
                </div>
              ) : (
                <div style={{pointerEvents:'none'}}>
                  <Upload size={32} color="var(--color-text-muted)" style={{marginBottom:'10px'}} />
                  <p style={{margin:0, fontWeight:600}}>Upload Document</p>
                  <p style={{margin:'5px 0 0 0', fontSize:'0.8rem', color:'var(--color-text-muted)'}}>PDFs, JPGs, or PNGs accepted</p>
                </div>
              )}
            </div>
          )}

          {uploadError && <p style={{color:'red', fontSize:'0.8rem', marginTop:'10px', textAlign:'center'}}>{uploadError}</p>}

          {aiResult && (
            <div style={{marginTop:'0', background:'var(--bg-body)', padding:'20px', borderRadius:'12px', border:'1px solid var(--accent-color)'}}>
              <div style={{marginBottom:'20px'}}>
                <label style={{fontSize:'0.75rem', textTransform:'uppercase', letterSpacing:'1px', color:'var(--color-text-muted)'}}>Recognised Condition</label>
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:'8px', background:'var(--color-surface)', padding:'12px', borderRadius:'8px', border:'1px solid var(--color-border)'}}>
                  <strong style={{fontSize:'1.1rem'}}>{aiResult.condition}</strong>
                  <button onClick={handleAddAiCondition} className="primary-btn filled" style={{padding:'6px 12px', fontSize:'0.8rem'}}>
                    <PlusCircle size={14} /> Add
                  </button>
                </div>
              </div>
              <div>
                <label style={{fontSize:'0.75rem', textTransform:'uppercase', letterSpacing:'1px', color:'var(--color-text-muted)'}}>Key Information</label>
                <div style={{marginTop:'8px', fontSize:'0.9rem', lineHeight:'1.6'}}>{aiResult.advice}</div>
              </div>
              <button className="primary-btn" style={{marginTop:'20px', width:'100%', fontSize:'0.8rem'}} onClick={() => { setAiResult(null); setUploadedFileName(''); }}>
                Scan Another
              </button>
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="card" style={{textAlign:'center', marginBottom:'24px'}}>
          <Trophy size={48} color="var(--success)" style={{margin:'0 auto 10px'}} />
          <h2>Health Praise</h2>
          <p style={{color:'var(--color-text-muted)', fontSize:'0.9rem'}}>Great job! You've maintained a consistent heart rate log for 7 days running.</p>
          <div className="badge praise" style={{marginTop:'10px'}}>+50 Cipher Points</div>
        </div>
        <div className="card">
          <h2>Known Conditions</h2>
          {conditions.map((c, i) => (
            <div key={i} className="metric-item">
              <span>{c}</span>
              <AlertCircle size={16} color="var(--accent-color)" />
            </div>
          ))}
          <form onSubmit={handleAddCondition} style={{marginTop:'15px', display:'flex', gap:'8px'}}>
            <input className="input" placeholder="Manually add condition..." value={newCondition} onChange={e=>setNewCondition(e.target.value)}/>
            <button className="primary-btn">+</button>
          </form>
        </div>
      </section>
    </div>
  );

  const renderClinicalCentre = () => (
    <div className="full-grid">
      {MOCK_TRIALS.map(trial => (
        <div key={trial.id} className="card" style={{display:'flex', flexDirection:'column', justifyContent:'space-between'}}>
          <div>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'start'}}>
              <span className="badge match">{trial.match}% MATCH</span>
              <span style={{fontSize:'0.8rem', fontWeight:'bold', color:'var(--success)'}}>{trial.pay}</span>
            </div>
            <h3 style={{margin:'12px 0 4px 0'}}>{trial.title}</h3>
            <p style={{margin:'0 0 16px 0', fontSize:'0.85rem', color:'var(--color-text-muted)'}}>{trial.sponsor}</p>
          </div>
          <button className="primary-btn" style={{width:'100%', display:'flex', justifyContent:'center', alignItems:'center', gap:'8px'}}>
            Sign Up <ChevronRight size={16} />
          </button>
        </div>
      ))}
    </div>
  );

  // remove_start
  const renderBackendConnect = () => (
    <div className="container" style={{maxWidth:'800px'}}>
      <div className="card" style={{marginBottom:'24px'}}>
        <div style={{display:'flex', alignItems:'center', gap:'12px', marginBottom:'16px'}}>
          <Server size={24} color="var(--accent-color)" />
          <h2 style={{margin:0}}>Connecting Clinical Cipher Backend</h2>
        </div>
        <p style={{lineHeight:'1.6', color:'var(--color-text-muted)'}}>
          Use this guide to connect your React frontend to our <strong>Flare (EVM)</strong> and <strong>Sui</strong> smart contracts.
        </p>
      </div>

      <div className="card" style={{marginBottom:'24px'}}>
        <div style={{display:'flex', alignItems:'center', gap:'12px', marginBottom:'16px', borderBottom:'1px solid var(--color-border)', paddingBottom:'12px'}}>
          <Terminal size={20} color="var(--color-text)" />
          <h3 style={{margin:0}}>1. Flare Network (Primary EVM)</h3>
        </div>
        <div style={{background:'#1e1e1e', color:'#d4d4d4', padding:'16px', borderRadius:'8px', fontSize:'0.85rem', fontFamily:'monospace', overflowX:'auto'}}>
          <div style={{color:'#6a9955'}}>// 1. Define Contract Details</div>
          <div>const FLARE_RPC = "https://coston2-api.flare.network/ext/C/rpc";</div>
          <div>const CONTRACT_ADDRESS = "0xYourContractAddressHere";</div>
          <div>const ABI = [ ... ];</div>
          <br/>
          <div style={{color:'#6a9955'}}>// 2. Function to Write Data</div>
          <div>async function submitToFlare(dataHash) &#123;</div>
          <div style={{paddingLeft:'20px'}}>const provider = new ethers.BrowserProvider(window.ethereum);</div>
          <div style={{paddingLeft:'20px'}}>const signer = await provider.getSigner();</div>
          <div style={{paddingLeft:'20px'}}>const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);</div>
          <div style={{paddingLeft:'20px'}}>await contract.submitHealthData(dataHash);</div>
          <div>&#125;</div>
        </div>
      </div>

      <div className="card">
        <div style={{display:'flex', alignItems:'center', gap:'12px', marginBottom:'16px', borderBottom:'1px solid var(--color-border)', paddingBottom:'12px'}}>
          <Code size={20} color="#3498db" />
          <h3 style={{margin:0}}>2. Sui Network (Move)</h3>
        </div>
        <div style={{background:'#1e1e1e', color:'#d4d4d4', padding:'16px', borderRadius:'8px', fontSize:'0.85rem', fontFamily:'monospace', overflowX:'auto'}}>
          <div style={{color:'#6a9955'}}>// 1. Import SDK</div>
          <div>import &#123; SuiClient &#125; from '@mysten/sui.js/client';</div>
          <br/>
          <div style={{color:'#6a9955'}}>// 2. Move Call</div>
          <div>async function submitToSui(digest) &#123;</div>
          <div style={{paddingLeft:'20px'}}>const tx = new TransactionBlock();</div>
          <div style={{paddingLeft:'20px'}}>tx.moveCall(&#123; target: '0xPackage::module::func', arguments: [tx.pure(digest)] &#125;);</div>
          <div>&#125;</div>
        </div>
      </div>
    </div>
  );
  // remove_end

  // --- Main Render ---
  return (
    <div className="app">
      <nav className="navbar">
        <a href="#" className="nav-brand">
          <Activity size={28} color="var(--accent-color)" />
          <span>Clinical Cipher</span>
        </a>

        {walletAddress && (
          <ul className="nav-links">
            <li className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
              <LayoutDashboard size={18} /> Dashboard
            </li>
            <li className={`nav-item ${activeTab === 'health' ? 'active' : ''}`} onClick={() => setActiveTab('health')}>
              <Stethoscope size={18} /> HealthCentre
            </li>
            <li className={`nav-item ${activeTab === 'clinical' ? 'active' : ''}`} onClick={() => setActiveTab('clinical')}>
              <FlaskConical size={18} /> ClinicalCentre
            </li>
            {/* remove_start */}
            <li className={`nav-item ${activeTab === 'backend' ? 'active' : ''}`} onClick={() => setActiveTab('backend')}>
              <Server size={18} /> Backend Connect
            </li>
            {/* remove_end */}
          </ul>
        )}

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button className="icon-btn" onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}
          </button>

          {walletAddress ? (
            <button className="primary-btn" onClick={disconnectWallet} title="Click to Disconnect">
              <span style={{marginRight:'8px'}}>{walletAddress.substring(0, 6)}...</span><LogOut size={14} />
            </button>
          ) : (
            <button className="primary-btn filled" onClick={connectWallet}>Connect Wallet</button>
          )}
        </div>
      </nav>

      <main className="container">
        {!walletAddress ? (
          <div className="auth-overlay">
            <Lock size={64} color="var(--accent-color)" style={{marginBottom: '20px'}} />
            <h1>Authentication Required</h1>
            <p style={{color: 'var(--color-text-muted)', maxWidth: '400px', margin: '0 auto 30px'}}>
              Please connect your wallet to access sensitive clinical data.
            </p>
            <button className="primary-btn filled" onClick={connectWallet}>Connect Wallet</button>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && renderDashboard()}
            {activeTab === 'health' && renderHealthCentre()}
            {activeTab === 'clinical' && renderClinicalCentre()}
            {/* remove_start */}
            {activeTab === 'backend' && renderBackendConnect()}
            {/* remove_end */}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
