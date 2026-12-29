// =========================================================================
// src/utils/integrityChecker.js
// FSRMS v2.0 — System Integrity Checker
// =========================================================================

import { detectClientCorruption, getSessionCredentials, hasOwnerServerSession } from './storageEngine';

export async function runIntegrityCheck(supabase, options = {}) {
  const { runDbChecks = false, silent = false } = options;
  const report = {
    timestamp: new Date().toISOString(),
    clientIssues: [],
    dbIssues: [],
    overallStatus: 'CLEAN', // 'CLEAN' | 'DEGRADED' | 'CRITICAL'
    recommendedAction: null
  };

  // === CLIENT-SIDE CHECKS ===
  try {
    report.clientIssues = await detectClientCorruption();
  } catch (err) {
    report.clientIssues = [{ type: 'CHECK_FAILED', error: err.message, severity: 'HIGH' }];
  }

  // === SUPABASE DB CHECKS (online + permission required) ===
  if (runDbChecks && supabase && hasOwnerServerSession(await getSessionCredentials())) {
    try {
      const checks = [
        ['check_orphan_transaction_items', 'ORPHAN_ITEMS', 'HIGH'],
        ['check_stale_drafts', 'STALE_DRAFTS', 'MEDIUM'],
        ['check_zero_amount_transactions', 'ZERO_AMOUNT_DONE', 'HIGH'],
      ];

      for (const [rpc, type, severity] of checks) {
        const { data, error } = await supabase.rpc(rpc);

        if (error) throw error;
        if (data?.count > 0) report.dbIssues.push({ type, count: data.count, severity });
      }
    } catch (err) {
      report.dbIssues.push({ type: 'DB_CHECK_FAILED', error: err.message, severity: 'MEDIUM' });
    }
  }

  // === SEVERITY AGGREGATION ===
  const allIssues = [...report.clientIssues, ...report.dbIssues];
  const hasCritical = allIssues.some(i => i.severity === 'CRITICAL');
  const hasHigh = allIssues.some(i => i.severity === 'HIGH');

  if (hasCritical) {
    report.overallStatus = 'CRITICAL';
    report.recommendedAction = 'FREEZE_AND_ALERT';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fsrms-hard-failure', { detail: report }));
    }
  } else if (hasHigh) {
    report.overallStatus = 'DEGRADED';
    report.recommendedAction = 'ALERT_IT';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sync-total-failure', { detail: report }));
    }
  } else if (report.dbIssues.some(issue => issue.type === 'DB_CHECK_FAILED')) {
    report.overallStatus = 'DEGRADED';
  }

  if (!silent) {
    if (report.overallStatus !== 'CLEAN') {
      console.warn('[INTEGRITY CHECK]', report.overallStatus, report);
    } else if (import.meta.env.DEV) {
      console.debug('[INTEGRITY CHECK]', report.overallStatus, report);
    }
  }

  return report;
}
