import {
  Calendar,
  LogOut,
  Menu,
  ShoppingBag,
  User,
  Users
} from 'lucide-react';
import { useState } from 'react';
import type { SystemUser, WorkspaceRole } from '../../types';
import NavigationGroups from '../NavigationGroups';

interface MobileNavigationProps {
  isMobile: boolean;
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: SystemUser;
  userRole: WorkspaceRole;
  handleLogout: () => void;
}

export default function MobileNavigation({ isMobile, currentTab, setCurrentTab, currentUser, userRole, handleLogout }: MobileNavigationProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <>
      {isMobile && (
        <div className="fixed bottom-0 left-0 right-0 h-16 bg-sidebar-bg border-t border-outline-variant flex justify-around items-center z-40 shadow-premium-lg px-2">
          <button
            onClick={() => { setCurrentTab('pos'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'pos' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Terminal POS</span>
          </button>
          <button
            onClick={() => { setCurrentTab('appointments'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'appointments' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Calendar className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Janji Temu</span>
          </button>
          <button
            onClick={() => { setCurrentTab('customers'); setIsMobileMenuOpen(false); }}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${currentTab === 'customers' && !isMobileMenuOpen ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Pelanggan</span>
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            aria-expanded={isMobileMenuOpen}
            className={`flex flex-col items-center justify-center flex-1 py-1 ${(isMobileMenuOpen || !['pos', 'appointments', 'customers'].includes(currentTab)) ? 'text-sidebar-active-text font-bold' : 'text-sidebar-inactive-text'}`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] mt-0.5">Lainnya</span>
          </button>
        </div>
      )}

      {/* Drawer Menu Lainnya */}
      {isMobile && isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-inverse-surface/40 backdrop-blur-xs">
          <div className="absolute inset-0" onClick={() => setIsMobileMenuOpen(false)} />
          <div className="relative bg-surface rounded-t-3xl p-4 sm:p-6 shadow-overlay max-h-[85dvh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-center pb-2 border-b border-border">
              <h3 className="text-sm font-bold text-on-surface uppercase tracking-wider">AuraDesk Menu</h3>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-muted-light hover:text-muted font-bold p-1">✕</button>
            </div>
            <NavigationGroups mobile currentTab={currentTab} userRole={userRole}
              onTabChange={tab => { setCurrentTab(tab); setIsMobileMenuOpen(false); }} />

            <div className="border-t border-border pt-4 flex flex-col gap-3.5">
              <div className="flex items-center gap-3 bg-surface-hover p-3 rounded-2xl border border-border">
                <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-on-solid"><User className="w-4 h-4" /></div>
                <div>
                  <span className="text-xs font-bold text-primary block leading-tight">{currentUser.nama_lengkap}</span>
                  <span className="text-[9px] font-bold text-muted-light block uppercase mt-0.5">{userRole}</span>
                </div>
              </div>
              <button
                onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
                className="w-full py-3 bg-danger-container text-danger hover:bg-danger-soft font-bold rounded-2xl text-xs flex justify-center items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Keluar Sistem
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
