import { useState } from 'react';
import { HelpCircle, Mail, ChevronDown, ChevronUp, FileText, Send } from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: "How does the Station Placement AI Score work?",
    a: "The score is computed dynamically based on a weighted sum of five key coefficient inputs: Traffic Intensity (near highways/intersections), EV Registration Density, local Population Density, Distance from Competitors, and Projected Future Demand Growth (retrieved from the Prophet forecasting model). Values are normalized from 0 to 100."
  },
  {
    q: "What does the Gap Score represent?",
    a: "The Gap Score represents the ratio of electric vehicle density to public charging ports. A score of 1.0 indicates sufficient charger count, while scores exceeding 8.0 denote critical EV charger desserts where grid operators should prioritize fast-charging station deployment."
  },
  {
    q: "How can I retrain the Facebook Prophet forecasting model?",
    a: "Select the 'Demand Forecasting' navigation tab and click the 'Retrain Prophet Engine' button. The system will pull the latest 104 weeks of telemetry from the database (or cache), fit Bayesian trend & seasonality models, and estimate future peak kW grid loads."
  },
  {
    q: "How does Emergency Mode affect grid operations?",
    a: "Toggling Emergency Mode (severe weather or grid overload) reduces standard port speeds to 30% grid limit. Priority evacuation segments are activated to preserve battery buffers for evacuating fleets, and outages are triggered in overload points."
  }
];

export function HelpSupportView() {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  
  // Support Form State
  const [subject, setSubject] = useState('');
  const [urgency, setUrgency] = useState('Medium');
  const [desc, setDesc] = useState('');
  const [ticketId, setTicketId] = useState<string | null>(null);

  const handleFAQToggle = (idx: number) => {
    setOpenIdx(openIdx === idx ? null : idx);
  };

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject || !desc) return;
    
    const randomId = 'EV-' + Math.floor(1000 + Math.random() * 9000);
    setTicketId(randomId);
    setSubject('');
    setDesc('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      {/* FAQs Column */}
      <div className="lg:col-span-2 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <h3 className="text-sm font-bold tracking-tight uppercase text-cyan-400 flex items-center gap-2">
            <HelpCircle className="w-4 h-4" />
            <span>Platform Knowledge Base & FAQs</span>
          </h3>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div 
                  key={idx} 
                  className="bg-black/25 border border-white/5 rounded-xl overflow-hidden transition-all duration-300"
                >
                  <button
                    onClick={() => handleFAQToggle(idx)}
                    className="w-full flex justify-between items-center p-4 text-left font-semibold text-xs text-white/90 hover:text-white transition-colors"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-cyan-400" /> : <ChevronDown className="w-4 h-4 text-white/40" />}
                  </button>
                  {isOpen && (
                    <div className="p-4 pt-0 text-xs text-white/50 leading-relaxed border-t border-white/5">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ticket Deck Column */}
      <div className="lg:col-span-1 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <h3 className="text-sm font-bold tracking-tight uppercase text-cyan-400 flex items-center gap-2">
            <Mail className="w-4 h-4" />
            <span>Submit Dispatch Ticket</span>
          </h3>

          {ticketId ? (
            <div className="bg-cyan-950/20 border border-cyan-500/20 rounded-xl p-4 text-center space-y-3">
              <div className="w-10 h-10 bg-cyan-500/10 border border-cyan-500/30 rounded-full flex items-center justify-center mx-auto text-cyan-400 animate-bounce">
                <FileText className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-white">Ticket Logged Successfully</h4>
              <p className="text-[10px] text-white/50 leading-relaxed">
                Your dispatch ticket has been assigned ID <strong className="text-cyan-400 font-mono">{ticketId}</strong>. Field engineers will review your telemetry logs shortly.
              </p>
              <button 
                onClick={() => setTicketId(null)}
                className="text-[10px] font-bold text-cyan-400 hover:underline"
              >
                Log another issue
              </button>
            </div>
          ) : (
            <form onSubmit={handleTicketSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Subject / Issue Summary</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Segment-3 grid load discrepancy"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-[#12101a]/70 border border-white/10 rounded-xl px-4 py-2 text-white placeholder-white/20 focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Urgency Priority</label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
                >
                  <option value="Low">Green - Low priority</option>
                  <option value="Medium">Yellow - Medium priority</option>
                  <option value="High">Orange - High priority</option>
                  <option value="Emergency">Red - Grid emergency</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Telemetry / Ticket description</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Detail coordinate anomalies or outages details..."
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full bg-[#12101a]/70 border border-white/10 rounded-xl px-4 py-2 text-white placeholder-white/20 focus:outline-none focus:border-cyan-500/50 transition-all text-xs resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-300 shadow-[0_4px_15px_rgba(6,182,212,0.2)] text-xs flex items-center justify-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Ticket</span>
              </button>
            </form>
          )}
        </div>
      </div>

    </div>
  );
}
