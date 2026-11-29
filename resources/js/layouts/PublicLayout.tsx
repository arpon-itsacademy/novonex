import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/shared/Navbar';
import { Footer } from '../components/shared/Footer';
import { HelplineFloatingButton } from '../components/shared/HelplineFloatingButton';

export const PublicLayout: React.FC = () => {
    return (
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#07080c] dark:text-slate-100 font-sans selection:bg-rose-600 selection:text-white transition-colors duration-200">
            <Navbar />
            <main className="flex-1">
                <Outlet />
            </main>
            <Footer />
            <HelplineFloatingButton />
        </div>
    );
};
