import React from 'react';
import { HelpCircle, Mail, MessageSquare, FileText, ChevronRight, BookOpen } from 'lucide-react';

export default function HelpPage() {
  const [resourceMessage, setResourceMessage] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-6 w-full min-w-0 pb-10">
      {/* Header */}
      <div className="flex justify-between items-end mb-1">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mb-1.5 flex items-center gap-3">
            <HelpCircle className="w-8 h-8 text-[#059669]" />
            Help &amp; Support
          </h2>
          <p className="text-[#64748B] font-medium">
            Find answers, get in touch with our team, or read the documentation.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
        {/* FAQ Section */}
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <h3 className="text-xl font-extrabold text-[#0F172A] mb-6">
            Frequently Asked Questions
          </h3>

          <div className="space-y-4">
            <div className="p-5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl">
              <h4 className="text-[#059669] font-bold mb-2">
                How does the AI predict my battery drain?
              </h4>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Our backend XGBoost Energy Regressor analyzes route distance from GraphHopper, speed, net elevation gain/descent, and dynamic traffic factor alongside your vehicle&apos;s usable battery capacity.
              </p>
            </div>

            <div className="p-5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl">
              <h4 className="text-[#059669] font-bold mb-2">What happens in Emergency Mode?</h4>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Emergency Mode disables your standard preferences (like avoiding tolls or preferred networks) and instantly locates the absolute closest charging station to prevent your car from dying. It also provides one-tap SOS sharing.
              </p>
            </div>

            <div className="p-5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl">
              <h4 className="text-[#059669] font-bold mb-2">How do I earn Eco Points?</h4>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Eco Points are automatically awarded at the end of every trip. You earn more points by driving efficiently, using regenerative braking, and choosing charging stations powered by renewable energy.
              </p>
            </div>
          </div>
        </div>

        {/* Contact & Docs */}
        <div className="flex flex-col gap-6">
          <div className="bg-gradient-to-br from-[#F1F5F9] to-white border border-[#059669]/25 rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
            <div className="w-12 h-12 bg-white border border-[#E2E8F0] text-[#059669] rounded-full flex items-center justify-center mb-4">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#0F172A] mb-2">Need live help?</h3>
            <p className="text-sm text-[#64748B] mb-6">
              Our support team is available 24/7 to assist with routing issues or account recovery.
            </p>
            <button
              type="button"
              onClick={() =>
                setResourceMessage(
                  'Support desk is available at support@ev-smartnav.local for account or routing inquiries.'
                )
              }
              className="w-full py-3 bg-[#059669] hover:bg-[#047857] text-white font-bold rounded-xl transition-colors shadow-xs"
            >
              Contact Support
            </button>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
            <h3 className="text-lg font-extrabold text-[#0F172A] mb-4">Resources</h3>
            {resourceMessage && (
              <p className="mb-3 text-xs font-semibold text-[#047857] bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3">
                {resourceMessage}
              </p>
            )}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  setResourceMessage(
                    'Quick Guide: Enter battery % in top bar, pick Source & Destination in Journey Planner, then book an AI Pitstop slot.'
                  )
                }
                className="w-full flex items-center justify-between p-3 hover:bg-[#F1F5F9] rounded-xl transition-colors group"
              >
                <div className="flex items-center gap-3 text-[#0F172A] group-hover:text-[#059669] transition-colors">
                  <BookOpen className="w-4 h-4 text-[#059669]" />
                  <span className="text-sm font-semibold">User Manual</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] group-hover:text-[#059669]" />
              </button>
              <a
                href="mailto:support@ev-smartnav.local?subject=EV%20SmartNav%20Driver%20Support"
                className="w-full flex items-center justify-between p-3 hover:bg-[#F1F5F9] rounded-xl transition-colors group"
              >
                <div className="flex items-center gap-3 text-[#0F172A] group-hover:text-[#059669] transition-colors">
                  <Mail className="w-4 h-4 text-[#059669]" />
                  <span className="text-sm font-semibold">Email Support</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] group-hover:text-[#059669]" />
              </a>
              <button
                type="button"
                onClick={() =>
                  setResourceMessage(
                    'EV SmartNav protects user routes & bookings under Supabase Row-Level Security policies.'
                  )
                }
                className="w-full flex items-center justify-between p-3 hover:bg-[#F1F5F9] rounded-xl transition-colors group"
              >
                <div className="flex items-center gap-3 text-[#0F172A] group-hover:text-[#059669] transition-colors">
                  <FileText className="w-4 h-4 text-[#059669]" />
                  <span className="text-sm font-semibold">Terms of Service</span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#64748B] group-hover:text-[#059669]" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
