import React, { useState } from 'react';
import { Headphones, Phone, MessageCircle, X, Clock, Mail, ExternalLink } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

export const HelplineFloatingButton: React.FC = () => {
    const { settings } = useSettings();
    const [isOpen, setIsOpen] = useState(false);

    const phoneNumber = settings?.contact_phone || '+880 1700 000000';
    const email = settings?.contact_email || 'support@nexcourses.com';
    const cleanPhone = phoneNumber.replace(/[^0-9]/g, '');

    return (
        <>
            {/* Floating Action Button */}
            <div className="fixed bottom-6 right-6 z-50">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="group relative flex items-center gap-2.5 px-5 py-3 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 text-white font-bold text-sm shadow-[0_10px_30px_rgba(249,115,22,0.45)] border border-orange-300/30 hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer"
                    aria-label="Open Helpline"
                >
                    <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4 text-white group-hover:rotate-12 transition-transform" />
                    </div>
                    <span className="tracking-wide text-sm font-black drop-shadow-xs">হেল্পলাইন</span>
                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                    </span>
                </button>
            </div>

            {/* Helpline Modal / Drawer */}
            {isOpen && (
                <div 
                    className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setIsOpen(false)}
                >
                    <div 
                        className="relative w-full max-w-md bg-[#0d0f17] border border-white/10 rounded-3xl p-6 shadow-2xl space-y-5 text-white"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/25">
                                    <Headphones className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-white">হেল্পলাইন সাপোর্ট</h3>
                                    <p className="text-xs text-slate-400 flex items-center gap-1">
                                        <Clock className="w-3 h-3 text-emerald-400" />
                                        <span>সকাল ১০টা - রাত ১০টা (শনি - বৃহস্পতি)</span>
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Direct Action Buttons */}
                        <div className="space-y-3">
                            {/* Call Direct */}
                            <a
                                href={`tel:${phoneNumber}`}
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:scale-105 transition-transform">
                                        <Phone className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400 font-medium">সরাসরি কল করুন</p>
                                        <p className="text-sm font-bold text-white font-mono">{phoneNumber}</p>
                                    </div>
                                </div>
                                <span className="px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 text-xs font-semibold">
                                    কল করুন
                                </span>
                            </a>

                            {/* WhatsApp Support */}
                            <a
                                href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent('Hello, I need help regarding NovoNex courses.')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
                                        <MessageCircle className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400 font-medium">হোয়াটসঅ্যাপ সাপোর্ট</p>
                                        <p className="text-sm font-bold text-white">ইনস্ট্যান্ট চ্যাট করুন</p>
                                    </div>
                                </div>
                                <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1">
                                    <span>WhatsApp</span>
                                    <ExternalLink className="w-3 h-3" />
                                </span>
                            </a>

                            {/* Email Support */}
                            <a
                                href={`mailto:${email}`}
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all group"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
                                        <Mail className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400 font-medium">ইমেইল সাপোর্ট</p>
                                        <p className="text-sm font-bold text-white truncate max-w-[200px]">{email}</p>
                                    </div>
                                </div>
                                <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 text-xs font-semibold">
                                    ইমেইল
                                </span>
                            </a>
                        </div>

                        {/* Footer note */}
                        <div className="text-center pt-2">
                            <p className="text-[11px] text-slate-500">
                                যেকোনো সমস্যায় আমাদের সাথে যোগাযোগ করতে পারেন। আমাদের সাপোর্ট টিম সর্বদা প্রস্তুত।
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
