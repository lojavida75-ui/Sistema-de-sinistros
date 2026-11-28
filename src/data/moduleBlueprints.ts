import { getSharedExtensionFiles } from './extension/sharedBlueprints';
import { getBackgroundExtensionFiles } from './extension/backgroundBlueprints';
import { getContentModuleExtensionFiles } from './extension/contentModulesBlueprints';
import { getManifestAndPopupExtensionFiles } from './extension/manifestAndPopupBlueprints';

export function getChromeExtensionFiles(targetOrigin: string): Record<string, string> {
  const normalizedOrigin = targetOrigin.replace(/\/$/, '') || 'http://localhost:3000';

  const stylesCss = `/* === Conversation Filter Bar above #pane-side === */
#sf-filter-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px 9px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: #0f172a;
  z-index: 20;
  flex-shrink: 0;
}

.sf-filter-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.sf-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: #ffffff;
  color: #334155;
  border: 1px solid #dbe2ea;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  box-shadow: 0 1px 1px rgba(15, 23, 42, 0.03);
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.sf-filter-btn:hover {
  background: #f1f5f9;
  border-color: #cbd5e1;
  color: #0f172a;
}

.sf-filter-btn:active {
  transform: scale(0.98);
}

.sf-filter-btn.is-active {
  background: #1d4ed8;
  color: #ffffff;
  border-color: #1d4ed8;
  box-shadow: 0 1px 3px rgba(29, 78, 216, 0.25);
}

.sf-filter-btn.is-waiting-filter.is-active {
  background: #b45309;
  border-color: #b45309;
  box-shadow: 0 1px 3px rgba(180, 83, 9, 0.25);
}

.sf-filter-btn.is-kanban {
  background: #0f172a;
  color: #ffffff;
  border-color: #0f172a;
}

.sf-filter-btn.is-kanban:hover {
  background: #1e293b;
}

.sf-filter-btn.is-add-label {
  background: #ffffff;
  color: #1d4ed8;
  border: 1px dashed #93c5fd;
  box-shadow: none;
}

.sf-filter-btn.is-add-label:hover {
  background: #eff6ff;
  border-color: #60a5fa;
}

.sf-filter-count {
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.07);
  color: inherit;
}

.sf-filter-btn.is-active .sf-filter-count {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.sf-filter-count.is-alert {
  background: #dc2626;
  color: #ffffff;
}

.sf-label-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  display: inline-block;
  flex-shrink: 0;
}

.sf-filter-row.is-rt-row {
  padding-top: 2px;
  border-top: 1px dashed #e2e8f0;
}

.sf-rt-prefix {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  letter-spacing: 0.01em;
  margin-right: 1px;
  user-select: none;
}

.sf-filter-btn.is-rt-btn {
  padding: 3px 7px;
  font-size: 10.5px;
}

.sf-filter-btn.is-rt-0.is-active {
  background: #0284c7;
  border-color: #0284c7;
  box-shadow: 0 1px 3px rgba(2, 132, 199, 0.25);
}

.sf-filter-btn.is-rt-1.is-active {
  background: #d97706;
  border-color: #d97706;
  box-shadow: 0 1px 3px rgba(217, 119, 6, 0.25);
}

.sf-filter-btn.is-rt-2.is-active {
  background: #ea580c;
  border-color: #ea580c;
  box-shadow: 0 1px 3px rgba(234, 88, 12, 0.25);
}

.sf-filter-btn.is-rt-3.is-active {
  background: #dc2626;
  border-color: #dc2626;
  box-shadow: 0 1px 3px rgba(220, 38, 38, 0.28);
}

.sf-filter-btn.is-rt-config {
  padding: 3px 6px;
  font-size: 11px;
  color: #475569;
  background: transparent;
  border: 1px solid #cbd5e1;
  box-shadow: none;
}

.sf-filter-btn.is-rt-config:hover {
  background: #e2e8f0;
  color: #0f172a;
}

.sf-rt-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.sf-rt-grid .sf-field {
  margin-bottom: 0;
}

.sf-rt-preview-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  margin-bottom: 10px;
}

.sf-rt-preview-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  background: #ffffff;
  border: 1px solid #dbe2ea;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  color: #1e293b;
  font-variant-numeric: tabular-nums;
}

.sf-rt-error {
  font-size: 11px;
  font-weight: 600;
  color: #dc2626;
  margin-bottom: 8px;
  min-height: 15px;
}

/* === Clean Clickable CRM Contact List Panel (replaces #pane-side during active filters) === */
#pane-side.sf-pane-hidden {
  display: none !important;
}

#sf-crm-list-panel {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  background: #ffffff;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: #0f172a;
  scrollbar-width: thin;
  scrollbar-color: #cbd5e1 transparent;
  overscroll-behavior: contain;
}

#sf-crm-list-panel::-webkit-scrollbar {
  width: 6px;
}

#sf-crm-list-panel::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 3px;
}

.sf-crm-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: #ffffff;
  border-bottom: 1px solid #e5e7eb;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.12s ease, border-color 0.12s ease;
  box-sizing: border-box;
}

.sf-crm-row:hover {
  background: #f8fafc;
}

.sf-crm-row.is-selected {
  background: #f1f5f9;
  box-shadow: inset 3px 0 0 #1d4ed8;
}

.sf-crm-row.is-reminder-due {
  background: #fef2f2;
  border: 1px solid #fca5a5;
  border-radius: 6px;
  margin: 4px 6px;
}

.sf-crm-row.is-reminder-due:hover {
  background: #fee2e2;
}

.sf-crm-avatar {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 999px;
  background: #e2e8f0;
  color: #334155;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  letter-spacing: 0.01em;
  overflow: hidden;
}

.sf-crm-avatar-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 999px;
  display: block;
}

.sf-crm-avatar-fallback {
  line-height: 1;
  user-select: none;
}

.sf-crm-insured-sub {
  font-size: 11px;
  color: #475569;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sf-crm-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sf-crm-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sf-crm-name {
  font-size: 13.5px;
  font-weight: 600;
  color: #0f172a;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.sf-crm-claim-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  flex-shrink: 0;
  background: #eff6ff;
  color: #1e40af;
  border: 1px solid #bfdbfe;
}

.sf-crm-claim-chip.is-overdue {
  background: #fef2f2;
  color: #b91c1c;
  border-color: #fecaca;
}

.sf-crm-claim-chip.is-warning {
  background: #fffbeb;
  color: #92400e;
  border-color: #fde68a;
}

.sf-crm-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #64748b;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
}

.sf-crm-cal-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: #64748b;
}

.sf-crm-days {
  flex-shrink: 0;
  color: #475569;
  font-weight: 500;
}

.sf-crm-sep {
  flex-shrink: 0;
  color: #94a3b8;
}

.sf-crm-reminder {
  flex-shrink: 0;
  color: #475569;
  font-weight: 500;
}

.sf-crm-reminder.is-due {
  color: #b91c1c;
  font-weight: 600;
}

.sf-crm-preview {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #64748b;
}

.sf-crm-time {
  flex-shrink: 0;
  color: #64748b;
}

.sf-crm-noreply {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  margin-top: 2px;
  padding: 2px 8px;
  border-radius: 4px;
  background: #fef2f2;
  color: #dc2626;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.sf-crm-noreply-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #dc2626;
  flex-shrink: 0;
}

.sf-crm-unread {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: #22c55e;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-sizing: border-box;
}

.sf-crm-row.is-waiting-client {
  background: #fefce8;
  border: 1.5px solid #eab308;
  border-radius: 6px;
  margin: 4px 6px;
}

.sf-crm-row.is-waiting-client:hover {
  background: #fef9c3;
}

.sf-crm-waiting-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  flex-shrink: 0;
  background: #fef9c3;
  color: #854d0e;
  border: 1px solid #facc15;
}

.sf-crm-replied-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-start;
  margin-top: 2px;
  padding: 2px 8px;
  border-radius: 4px;
  background: #ecfdf5;
  color: #047857;
  border: 1px solid #a7f3d0;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.sf-crm-empty {
  padding: 32px 18px;
  text-align: center;
  font-size: 12px;
  color: #64748b;
  line-height: 1.5;
}

.sf-crm-empty-btn {
  margin-top: 10px;
  padding: 6px 12px;
  font-size: 11px;
  font-weight: 600;
  color: #1d4ed8;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  cursor: pointer;
}

.sf-crm-empty-btn:hover {
  background: #dbeafe;
}

/* Quiet read-only inline badges on native WhatsApp Web rows (zero action buttons) */
.sf-row-badges {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 3px;
  margin-top: 1px;
  overflow: hidden;
  font-family: system-ui, -apple-system, sans-serif;
  min-height: 16px;
  pointer-events: none;
}

.sf-row-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1.45;
  white-space: nowrap;
  flex-shrink: 0;
  background: #eff6ff;
  color: #1e3a8a;
  border: 1px solid #bfdbfe;
}

.sf-row-tag.is-attendance {
  background: #ecfdf5;
  color: #065f46;
  border-color: #a7f3d0;
}

.sf-row-tag.is-waiting {
  background: #fefce8;
  color: #854d0e;
  border-color: #eab308;
}

.sf-row-tag.is-overdue {
  background: #fef2f2;
  color: #991b1b;
  border-color: #fecaca;
}

.sf-row-tag.is-warning {
  background: #fffbeb;
  color: #92400e;
  border-color: #fde68a;
}

.sf-row-tag.is-custom {
  background: #f8fafc;
  color: #0f172a;
  border: 1px solid #cbd5e1;
}

.sf-row-tag.is-reminder {
  background: #fffbeb;
  color: #b45309;
  border-color: #fcd34d;
}

.sf-row-tag.is-replied {
  background: #ecfdf5;
  color: #047857;
  border-color: #a7f3d0;
}

.sf-row-tag.is-ignored {
  background: #f1f5f9;
  color: #475569;
  border-color: #cbd5e1;
}

/* === Dedicated Chat Mini CRM Toolbar Dock (right below #main header) === */
.sf-header-cluster {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  width: 100%;
  padding: 7px 14px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  box-sizing: border-box;
  flex-shrink: 0;
  z-index: 15;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.sf-dock-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.sf-dock-sep {
  width: 1px;
  height: 18px;
  background: #cbd5e1;
  flex-shrink: 0;
  margin: 0 1px;
}

.sf-btn-split {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.sf-btn-split .sf-crm-btn {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
  border-right-width: 0;
}

.sf-btn-split .sf-crm-icon-btn {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.sf-claim-balloon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  background: #eff6ff;
  color: #1e3a8a;
  border: 1px solid #bfdbfe;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.sf-claim-balloon:hover {
  background: #dbeafe;
}

.sf-claim-balloon.is-overdue {
  background: #fef2f2;
  color: #991b1b;
  border-color: #fecaca;
}

.sf-claim-balloon.is-warning {
  background: #fffbeb;
  color: #92400e;
  border-color: #fde68a;
}

.sf-stage-select {
  height: 28px;
  max-width: 150px;
  padding: 0 8px;
  font-size: 11px;
  font-weight: 600;
  color: #0f172a;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  cursor: pointer;
  flex-shrink: 0;
}

.sf-crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  background: #ffffff;
  color: #334155;
  border: 1px solid #dbe2ea;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  box-shadow: 0 1px 1px rgba(15, 23, 42, 0.03);
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.sf-crm-btn:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
  color: #0f172a;
}

.sf-crm-btn:active {
  transform: scale(0.98);
}

.sf-crm-btn.is-queue-waiting:hover {
  background: #fffbeb;
  border-color: #f59e0b;
  color: #92400e;
}

.sf-crm-btn.is-waiting-active {
  background: #fef3c7;
  color: #92400e;
  border-color: #eab308;
  box-shadow: 0 1px 2px rgba(234, 179, 8, 0.18);
}

.sf-crm-btn.is-waiting-active:hover {
  background: #fde68a;
}

.sf-crm-btn.is-queue-replied:hover {
  background: #ecfdf5;
  border-color: #34d399;
  color: #047857;
}

.sf-crm-btn.is-replied-active {
  background: #d1fae5;
  color: #065f46;
  border-color: #10b981;
  box-shadow: 0 1px 2px rgba(16, 185, 129, 0.18);
}

.sf-crm-btn.is-replied-active:hover {
  background: #a7f3d0;
}

.sf-crm-btn.is-sig-active {
  background: #eff6ff;
  color: #1d4ed8;
  border-color: #60a5fa;
}

.sf-crm-btn.is-sig-active:hover {
  background: #dbeafe;
}

.sf-crm-btn.is-ignored-active {
  background: #e2e8f0;
  color: #334155;
  border-color: #94a3b8;
}

.sf-crm-btn.is-ignored-active:hover {
  background: #cbd5e1;
}

.sf-crm-btn-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #e2e8f0;
  color: #0f172a;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.sf-ignore-cat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.sf-ignore-cat-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.sf-ignore-cat-btn:hover {
  background: #eff6ff;
  border-color: #3b82f6;
}

.sf-ignore-cat-title {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.sf-ignore-cat-desc {
  font-size: 10.5px;
  color: #64748b;
  line-height: 1.3;
}

.sf-crm-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: #ffffff;
  color: #475569;
  border: 1px solid #dbe2ea;
  border-radius: 7px;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: 0 1px 1px rgba(15, 23, 42, 0.03);
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.sf-crm-icon-btn:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
  color: #0f172a;
}

.sf-crm-icon-btn.is-sig-active {
  background: #eff6ff;
  color: #1d4ed8;
  border-color: #60a5fa;
}

.sf-btn-svg {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.sf-finish-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  background: #fff1f2;
  color: #be123c;
  border: 1px solid #fecdd3;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  box-shadow: 0 1px 1px rgba(190, 18, 60, 0.05);
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
}

.sf-finish-btn:hover {
  background: #ffe4e6;
  border-color: #fda4af;
}

.sf-finish-btn:active {
  transform: scale(0.98);
}

.sf-open-claim-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  background-color: #0f172a;
  color: #ffffff;
  border: 1px solid #0f172a;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.18);
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
}

.sf-open-claim-btn:hover {
  background-color: #1d4ed8;
  border-color: #1d4ed8;
}

.sf-open-claim-btn:active {
  transform: scale(0.98);
}

/* Media downloader modal */
.sf-media-modal-card {
  width: 720px;
  max-width: 95vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  padding: 18px 20px;
  box-shadow: 0 20px 30px -8px rgba(15, 23, 42, 0.22);
  color: #0f172a;
  box-sizing: border-box;
}

.sf-media-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 0 8px;
}

.sf-media-tab {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.sf-media-tab:hover {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #1d4ed8;
}

.sf-media-tab.is-active {
  background: #1d4ed8;
  border-color: #1d4ed8;
  color: #ffffff;
}

.sf-media-all-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 10px;
  margin-bottom: 6px;
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  border-radius: 8px;
}

.sf-media-all-label {
  font-size: 11px;
  font-weight: 700;
  color: #0c4a6e;
}

.sf-media-all-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sf-media-btn-zip {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #047857;
  background: #059669;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.12s ease;
}

.sf-media-btn-zip:hover:not(:disabled) {
  background: #047857;
}

.sf-media-btn-zip:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.sf-media-btn-loose {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #1d4ed8;
  background: #1d4ed8;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.12s ease;
}

.sf-media-btn-loose:hover:not(:disabled) {
  background: #1e40af;
}

.sf-media-btn-loose:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.sf-media-progress {
  display: none;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  margin-bottom: 8px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
}

.sf-media-progress.is-visible {
  display: flex;
}

.sf-media-progress-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  font-weight: 600;
  color: #0f172a;
}

.sf-media-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
}

.sf-media-progress-fill {
  height: 100%;
  width: 0%;
  background: #1d4ed8;
  border-radius: 999px;
  transition: width 0.15s ease;
}

.sf-media-cancel-btn {
  padding: 3px 9px;
  border-radius: 5px;
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.sf-media-cancel-btn:hover {
  background: #fee2e2;
}

.sf-media-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 0 10px;
  border-bottom: 1px solid #e2e8f0;
}

.sf-media-scroll {
  overflow-y: auto;
  flex: 1;
  min-height: 150px;
  padding: 12px 0;
}

.sf-media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
  gap: 10px;
}

.sf-media-tile {
  position: relative;
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
  background: #f8fafc;
  cursor: pointer;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

.sf-media-tile.is-checked {
  border-color: #1d4ed8;
  box-shadow: 0 0 0 1px #1d4ed8;
}

.sf-media-tile img {
  width: 100%;
  height: 118px;
  object-fit: cover;
  display: block;
  background: #e2e8f0;
  image-rendering: auto;
}

.sf-media-check {
  position: absolute;
  top: 6px;
  left: 6px;
  width: 18px;
  height: 18px;
  margin: 0;
  cursor: pointer;
  accent-color: #1d4ed8;
  z-index: 2;
}

.sf-media-cap {
  padding: 5px 7px;
  font-size: 10px;
  color: #475569;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}

.sf-doc-list {
  margin-top: 14px;
  border-top: 1px solid #e2e8f0;
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-doc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  cursor: pointer;
}

.sf-doc-row.is-checked {
  border-color: #1d4ed8;
  background: #eff6ff;
}

.sf-doc-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.sf-doc-check {
  width: 16px;
  height: 16px;
  margin: 0;
  flex-shrink: 0;
  cursor: pointer;
  accent-color: #1d4ed8;
}

.sf-doc-ext {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  background: #dbeafe;
  color: #1e40af;
  flex-shrink: 0;
}

.sf-doc-ext.is-pdf {
  background: #fee2e2;
  color: #b91c1c;
}

.sf-sig-preview {
  padding: 9px 11px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 6px;
  font-size: 12px;
  color: #0f172a;
  margin-top: 6px;
}

/* === Modals, Popovers & Kanban Overlay === */
.sf-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(15, 23, 42, 0.54);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  font-family: system-ui, -apple-system, sans-serif;
}

.sf-modal-card {
  width: 440px;
  max-width: 94vw;
  max-height: 90vh;
  overflow-y: auto;
  background: #ffffff;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  padding: 20px;
  box-shadow: 0 20px 30px -8px rgba(15, 23, 42, 0.2);
  color: #0f172a;
}

.sf-modal-title {
  margin: 0 0 4px;
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}

.sf-modal-subtitle {
  margin: 0 0 14px;
  font-size: 12px;
  color: #475569;
}

.sf-field {
  margin-bottom: 12px;
}

.sf-field label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 4px;
  color: #334155;
}

.sf-field input,
.sf-field textarea,
.sf-field select {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 12px;
  font-family: inherit;
  color: #0f172a;
  background: #ffffff;
}

.sf-summary-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  padding: 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 12px;
  margin-bottom: 12px;
}

.sf-summary-label {
  display: block;
  font-size: 10px;
  font-weight: 600;
  color: #64748b;
  margin-bottom: 2px;
}

.sf-summary-value {
  font-weight: 600;
  color: #0f172a;
}

.sf-pending-list {
  margin: 6px 0 0;
  padding-left: 16px;
  font-size: 11px;
  color: #475569;
}

.sf-template-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sf-template-btn {
  text-align: left;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sf-template-btn:hover {
  background: #eff6ff;
  border-color: #93c5fd;
}

.sf-template-title {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.sf-template-desc {
  font-size: 11px;
  color: #475569;
  line-height: 1.35;
}

.sf-quick-preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.sf-preset-btn {
  padding: 5px 9px;
  font-size: 11px;
  font-weight: 600;
  background: #f1f5f9;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  cursor: pointer;
}

.sf-preset-btn:hover {
  background: #e2e8f0;
}

.sf-notes-history {
  max-height: 140px;
  overflow-y: auto;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 8px;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}

.sf-note-item {
  font-size: 11px;
  color: #1e293b;
  padding-bottom: 6px;
  border-bottom: 1px solid #e2e8f0;
}

.sf-note-item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.sf-note-meta {
  font-size: 10px;
  color: #64748b;
  margin-bottom: 2px;
}

.sf-label-check-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #ffffff;
  margin-bottom: 6px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.sf-label-check-row:hover {
  background: #f8fafc;
}

.sf-swatch-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.sf-swatch {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 2px solid transparent;
  cursor: pointer;
}

.sf-swatch.is-selected {
  border-color: #0f172a;
  transform: scale(1.1);
}

.sf-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}

.sf-btn-cancel {
  padding: 7px 12px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  color: #0f172a;
}

.sf-btn-confirm {
  padding: 7px 14px;
  background: #1d4ed8;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.sf-btn-confirm:hover {
  background: #1e40af;
}

/* === Kanban Mini CRM Overlay === */
.sf-kanban-card-shell {
  width: 96vw;
  max-width: 1380px;
  height: 88vh;
  background: #f8fafc;
  border-radius: 12px;
  border: 1px solid #cbd5e1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28);
}

.sf-kanban-topbar {
  padding: 14px 18px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sf-kanban-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sf-kanban-input {
  padding: 6px 10px;
  font-size: 12px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  width: 220px;
  background: #ffffff;
  color: #0f172a;
}

.sf-kanban-board {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(6, minmax(225px, 1fr));
  gap: 12px;
  padding: 14px 16px;
  overflow-x: auto;
  overflow-y: hidden;
  align-items: start;
}

.sf-kanban-col {
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  max-height: 100%;
  overflow: hidden;
}

.sf-kanban-col-head {
  padding: 10px 12px;
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.sf-kanban-col-body {
  padding: 8px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sf-kcard {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-kcard.is-unread {
  border-color: #f59e0b;
  background: #fffbeb;
}

.sf-kcard-name {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
}

.sf-kcard-meta {
  font-size: 11px;
  color: #475569;
  line-height: 1.35;
}

.sf-kcard-actions {
  display: flex;
  gap: 5px;
  padding-top: 4px;
}

.sf-kcard-btn {
  flex: 1;
  padding: 5px 6px;
  font-size: 10px;
  font-weight: 600;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
  cursor: pointer;
  white-space: nowrap;
}

.sf-kcard-btn:hover {
  background: #e2e8f0;
}

.sf-kcard-btn.is-primary {
  background: #1d4ed8;
  border-color: #1d4ed8;
  color: #ffffff;
}

/* Toast notification inside WhatsApp Web */
.sf-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 100000;
  padding: 10px 14px;
  background: #0f172a;
  color: #ffffff;
  border: 1px solid #334155;
  border-radius: 8px;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
}

/* v3.11.0: + Atendimento button, Feed/Import modal & Enhanced Media badges */
.sf-crm-btn.is-add-attendance {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #1d4ed8;
  font-weight: 700;
}

.sf-crm-btn.is-add-attendance:hover {
  background: #dbeafe;
  border-color: #60a5fa;
  color: #1e40af;
}

.sf-filter-btn.is-feed-btn {
  background: #eff6ff;
  border-color: #93c5fd;
  color: #1d4ed8;
  font-weight: 600;
}

.sf-filter-btn.is-feed-btn:hover {
  background: #dbeafe;
  border-color: #60a5fa;
}

.sf-media-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.02em;
  background: rgba(15, 23, 42, 0.82);
  color: #ffffff;
  pointer-events: none;
}

.sf-media-badge.is-video {
  background: rgba(124, 58, 237, 0.9);
}

.sf-media-badge.is-hd {
  background: rgba(5, 150, 105, 0.9);
}

.sf-media-badge.is-loading {
  background: rgba(30, 64, 175, 0.85);
}

.sf-media-placeholder {
  width: 100%;
  height: 112px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: #f1f5f9;
  color: #475569;
  font-size: 11px;
  font-weight: 600;
}

.sf-feed-modal-card {
  width: 560px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 36px);
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-radius: 12px;
  padding: 18px;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.35);
  border: 1px solid #e2e8f0;
  color: #0f172a;
}

.sf-feed-toggle-box {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  margin-bottom: 10px;
  cursor: pointer;
}

.sf-feed-toggle-box input {
  margin-top: 2px;
  width: 15px;
  height: 15px;
  accent-color: #1d4ed8;
  cursor: pointer;
}

.sf-feed-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.sf-feed-tab {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.sf-feed-tab.is-active {
  background: #0f172a;
  border-color: #0f172a;
  color: #ffffff;
}

.sf-feed-list {
  flex: 1;
  overflow-y: auto;
  max-height: 330px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-feed-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 9px;
  border-radius: 7px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.sf-feed-row:hover {
  border-color: #93c5fd;
  background: #f8fafc;
}

.sf-feed-row.is-selected {
  border-color: #1d4ed8;
  background: #eff6ff;
}

.sf-feed-row input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: #1d4ed8;
  flex-shrink: 0;
  cursor: pointer;
}

.sf-feed-avatar {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  background: #dbeafe;
  color: #1d4ed8;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.sf-feed-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.sf-feed-info {
  flex: 1;
  min-width: 0;
}

.sf-feed-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sf-feed-name {
  font-size: 12px;
  font-weight: 700;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sf-feed-time {
  font-size: 10px;
  color: #64748b;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.sf-feed-sub {
  margin-top: 2px;
  font-size: 11px;
  color: #475569;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sf-feed-pill-unread {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: #dc2626;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}`;

  const contentMainJs = `(function () {
  if (window.__SF_CONTENT_LOADED__) return;
  window.__SF_CONTENT_LOADED__ = true;

  // Consume shared & modular layers loaded cleanly before content/main.js
  const C = globalThis.SF_SHARED_CONSTANTS;
  const U = globalThis.SF_SHARED_UTILS;
  const M = globalThis.SF_SHARED_MATCHING;
  const WA = globalThis.SF_WA_DOM;
  const AUDIO = globalThis.SF_AUDIO_SHIELD;
  const MZIP = globalThis.SF_MEDIA_ZIP;
  const ARCHIVER_FACTORY = globalThis.SF_ARCHIVER_WORKER;
  const DEFAULT_ORIGIN = C.DEFAULT_ORIGIN || '${normalizedOrigin}';
  const diag = U.createDiagLogger('content:main', 40);

  // =========================================================================
  // Bridge de Comunicação com o Store/Module Interno do WhatsApp Web
  // (wa-page-bridge.js no contexto MAIN <-> content/main.js via window.postMessage)
  // =========================================================================
  const WA_BRIDGE_CHANNEL = 'SINISTROFLOW_WA_BRIDGE';
  const waBridgePending = new Map();
  let waBridgeReady = false;
  let waBridgeLoader = 'none';
  let waBridgeSeq = 0;

  const PASSIVE_WA_BRIDGE_ACTIONS = new Set(['GET_CHAT_FEED', 'GET_ACTIVE_CHAT', 'GET_AVATARS']);

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.origin && event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.channel !== WA_BRIDGE_CHANNEL || msg.direction !== 'to-content') return;

    if (msg.type === 'MIC_STATE') {
      if (msg.active) {
        if (typeof enterAudioFreezeMode === 'function') {
          enterAudioFreezeMode('mic-live');
        }
      } else {
        if (typeof markMicRecentlyStopped === 'function') {
          markMicRecentlyStopped(950);
        }
      }
      return;
    }

    if (msg.type === 'BRIDGE_READY') {
      waBridgeReady = Boolean(msg.ready);
      waBridgeLoader = msg.loader || 'unknown';
      if (waBridgeReady && typeof syncChatFeedFromStore === 'function') {
        setTimeout(() => syncChatFeedFromStore('bridge-ready'), 500);
      }
      if (waBridgeReady && archiverWorker) {
        archiverWorker.scheduleCatchup('bridge-ready', 8000);
      }
      return;
    }

    if (msg.type === 'ARCHIVER_INCOMING_MEDIA' && msg.item) {
      if (archiverWorker) {
        archiverWorker.enqueueItem(msg.item, false);
      }
      return;
    }

    if (msg.requestId && waBridgePending.has(msg.requestId)) {
      const entry = waBridgePending.get(msg.requestId);
      waBridgePending.delete(msg.requestId);
      clearTimeout(entry.timer);
      entry.resolve(msg.response || { ok: false, error: 'Resposta vazia da ponte.' });
    }
  });

  function requestWaStore(action, payload, timeoutMs) {
    return new Promise((resolve) => {
      if (
        PASSIVE_WA_BRIDGE_ACTIONS.has(action) &&
        typeof isWhatsAppAudioBusy === 'function' &&
        isWhatsAppAudioBusy()
      ) {
        resolve({ ok: false, skipped: 'audio-busy' });
        return;
      }
      const requestId = 'sfreq_' + Date.now() + '_' + ++waBridgeSeq;
      const timer = setTimeout(() => {
        if (waBridgePending.has(requestId)) {
          waBridgePending.delete(requestId);
          resolve({ ok: false, error: 'timeout' });
        }
      }, timeoutMs || 2200);

      waBridgePending.set(requestId, { resolve, timer });
      try {
        window.postMessage(
          {
            channel: WA_BRIDGE_CHANNEL,
            direction: 'to-page',
            requestId,
            action,
            payload: payload || {},
          },
          window.location.origin
        );
      } catch (err) {
        waBridgePending.delete(requestId);
        clearTimeout(timer);
        diag.warn('requestWaStore:' + action, err);
        resolve({ ok: false, error: String(err) });
      }
    });
  }

  // Ping MAIN-world bridge shortly after boot if announcement already happened before document_idle
  setTimeout(() => {
    if (!waBridgeReady) {
      requestWaStore('PING', {}, 1500).then((res) => {
        if (res && res.ok && res.ready) {
          waBridgeReady = true;
          waBridgeLoader = res.loader || waBridgeLoader;
        }
      });
    }
  }, 1200);

  const FILTER_BAR_ID = 'sf-filter-bar';
  const CRM_LIST_ID = 'sf-crm-list-panel';
  const CLUSTER_ID = 'sf-whatsapp-header-cluster';
  const KANBAN_ID = 'sf-kanban-overlay';

  const CLAIM_STAGES = [
    'Cliente fez pedido',
    'Comunicado a cia',
    'Cliente mandou documentos',
    'Documentos complementados',
    'Encerramento',
    'Pagamento efetivado ou encerrado',
  ];

  const ACTIVE_KANBAN_STAGES = CLAIM_STAGES.slice(0, 5);

  const LABEL_COLORS = [
    '#1d4ed8',
    '#dc2626',
    '#d97706',
    '#16a34a',
    '#7c3aed',
    '#0284c7',
    '#db2777',
    '#475569',
  ];

  const DEFAULT_RT_THRESHOLDS = C.DEFAULT_RESPONSE_TIME_THRESHOLDS || { t1: 15, t2: 60, t3: 240 };

  let cachedClaims = [];
  let cachedUnreadMap = {};
  let cachedLabels = [];
  let cachedContactLabels = {};
  let cachedContactDirectory = {};
  let cachedManualAttendance = {};
  let cachedWaitingClientMap = {};
  let cachedIgnoredContactsMap = {};
  let cachedMarkedRepliedMap = {};
  let cachedDismissedQueueMap = {};
  let cachedSignatureConfig = { enabled: false, text: '', bold: true };
  let cachedLocalNotes = {};
  let cachedReminders = [];
  let cachedOrigin = DEFAULT_ORIGIN;
  let cachedAutoFeedUnread = false;
  let cachedRtThresholds = { ...DEFAULT_RT_THRESHOLDS };
  let cachedAttendanceNotifSound = 'sinistro_duplo';
  let cachedAttendanceNotifVolume = 80;
  let archiverWorker = null;

  const ATTENDANCE_SOUND_OPTIONS = C.ATTENDANCE_SOUND_OPTIONS;
  const normalizeAttendanceSoundId = U.normalizeAttendanceSoundId;
  const normalizeAttendanceSoundVol = U.normalizeAttendanceSoundVol;

  function playAttendanceNotificationTone(soundId, volumePct, isTest) {
    return AUDIO.playAttendanceNotificationTone(
      soundId || cachedAttendanceNotifSound,
      volumePct !== undefined ? volumePct : cachedAttendanceNotifVolume,
      isTest
    );
  }

  let storeChatFeedCache = [];
  let storeChatFeedCacheTs = 0;
  let domRowOrderMap = new Map();
  let lastStoreFeedSyncTs = 0;
  let hasShownReopenSummary = false;
  // Bounded LRU caches prevent RAM creep across 12h+ WhatsApp Web sessions
  const avatarRuntimeCache = U.createLruMap(C.STORAGE_LIMITS.LRU_AVATAR_CACHE || 400);
  const failedAvatarUrls = U.createLruSet(C.STORAGE_LIMITS.LRU_FAILED_AVATARS || 300);
  const avatarLookupCooldown = U.createLruMap(C.STORAGE_LIMITS.LRU_AVATAR_COOLDOWN || 400);
  let avatarHydrateTimer = null;

  function normalizeRtThresholds(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const t1 = Math.round(Number(src.t1));
    const t2 = Math.round(Number(src.t2));
    const t3 = Math.round(Number(src.t3));
    if (
      Number.isFinite(t1) &&
      Number.isFinite(t2) &&
      Number.isFinite(t3) &&
      t1 >= 1 &&
      t2 > t1 &&
      t3 > t2 &&
      t3 <= 10080
    ) {
      return { t1, t2, t3 };
    }
    return { ...DEFAULT_RT_THRESHOLDS };
  }

  function formatRtMinutes(totalMin) {
    const mins = Math.max(1, Math.round(Number(totalMin) || 0));
    if (mins < 60) return mins + 'm';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem === 0 ? hrs + 'h' : hrs + 'h' + rem + 'm';
  }

  function getResponseTimeBands(thresholds) {
    const cfg = normalizeRtThresholds(thresholds || cachedRtThresholds);
    return [
      {
        idx: 0,
        key: 'rt:0',
        label: '0–' + formatRtMinutes(cfg.t1),
        color: '#0284c7',
        extraClass: 'is-rt-btn is-rt-0',
        alert: false,
      },
      {
        idx: 1,
        key: 'rt:1',
        label: formatRtMinutes(cfg.t1) + '–' + formatRtMinutes(cfg.t2),
        color: '#d97706',
        extraClass: 'is-rt-btn is-rt-1',
        alert: false,
      },
      {
        idx: 2,
        key: 'rt:2',
        label: formatRtMinutes(cfg.t2) + '–' + formatRtMinutes(cfg.t3),
        color: '#ea580c',
        extraClass: 'is-rt-btn is-rt-2',
        alert: false,
      },
      {
        idx: 3,
        key: 'rt:3',
        label: '+' + formatRtMinutes(cfg.t3),
        color: '#dc2626',
        extraClass: 'is-rt-btn is-rt-3',
        alert: true,
      },
    ];
  }

  function computeResponseTimeBucket(awaitingReplySince, nowMs) {
    const since = Number(awaitingReplySince || 0);
    if (!since || Number.isNaN(since)) return -1;
    const elapsedMin = Math.max(0, (nowMs - since) / 60000);
    const cfg = normalizeRtThresholds(cachedRtThresholds);
    if (elapsedMin < cfg.t1) return 0;
    if (elapsedMin < cfg.t2) return 1;
    if (elapsedMin < cfg.t3) return 2;
    return 3;
  }

  // activeFilter: 'all' | 'active' | 'waiting_client' | 'unread' | 'docs' | 'sla' | 'rt:0..3' | 'label:<id>'
  let activeFilter = 'all';
  try {
    const savedFilter = sessionStorage.getItem('sf_active_filter');
    if (savedFilter) activeFilter = savedFilter;
  } catch {
    // ignore sessionStorage error
  }

  function setActiveFilter(next) {
    activeFilter = next || 'all';
    clearUserInteractionPause();
    invalidateUnifiedCache();
    try {
      sessionStorage.setItem('sf_active_filter', activeFilter);
    } catch {
      // ignore
    }
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
  }

  let lastUnreadPayloadSignature = '';
  let lastHeaderSignature = '';
  let lastFilterBarSignature = '';
  let lastFilterBarStructSignature = '';
  let lastCrmListSignature = '';
  let lastCrmRenderedFilter = '';
  let lastAutoAttendKey = '';
  let lastAutoAttendTs = 0;
  let dirPersistTimer = null;
  let dirPersistDirty = false;
  let lastSelfDirPersistTs = 0;
  let isDispatchingSignedSend = false;
  let kanbanSearch = '';
  let kanbanLabelFilter = '';
  let kanbanOnlyUnread = false;

  // Performance & zero-flicker state: memoized unified list + Pause-on-Scroll/Typing smooth flush
  let unifiedContactsCache = null;
  let unifiedContactsCacheTs = 0;
  let userScrollingUntil = 0;
  let userTypingUntil = 0;
  let pendingSmoothRefresh = false;
  let smoothRefreshTimer = null;
  let smoothRafId = 0;

  function invalidateUnifiedCache() {
    unifiedContactsCache = null;
    unifiedContactsCacheTs = 0;
  }

  function getUnifiedTrackedContactsCached() {
    const now = Date.now();
    if (unifiedContactsCache && now - unifiedContactsCacheTs < 1400) {
      return unifiedContactsCache;
    }
    unifiedContactsCache = buildUnifiedTrackedContacts();
    unifiedContactsCacheTs = now;
    return unifiedContactsCache;
  }

  function isUserActivelyInteracting() {
    const now = Date.now();
    return now < userScrollingUntil || now < userTypingUntil;
  }

  function clearUserInteractionPause() {
    userScrollingUntil = 0;
    userTypingUntil = 0;
    pendingSmoothRefresh = false;
    if (smoothRefreshTimer) {
      clearTimeout(smoothRefreshTimer);
      smoothRefreshTimer = null;
    }
  }

  function scheduleSmoothFlush(delayMs) {
    if (smoothRefreshTimer) clearTimeout(smoothRefreshTimer);
    smoothRefreshTimer = setTimeout(() => {
      smoothRefreshTimer = null;
      if (isWhatsAppAudioBusy()) {
        pendingSmoothRefresh = true;
        enterAudioFreezeMode('smooth-flush-defer');
        return;
      }
      if (isUserActivelyInteracting()) {
        const waitLeft = Math.max(userScrollingUntil, userTypingUntil) - Date.now() + 30;
        scheduleSmoothFlush(Math.max(120, waitLeft));
        return;
      }
      if (!pendingSmoothRefresh) return;
      pendingSmoothRefresh = false;
      if (smoothRafId) cancelAnimationFrame(smoothRafId);
      smoothRafId = requestAnimationFrame(() => {
        smoothRafId = 0;
        if (isWhatsAppAudioBusy()) return;
        invalidateUnifiedCache();
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      });
    }, delayMs);
  }

  function markUserScrolling() {
    userScrollingUntil = Date.now() + 450;
    scheduleSmoothFlush(470);
  }

  function markUserTyping() {
    userTypingUntil = Date.now() + 700;
    scheduleSmoothFlush(720);
  }

  // Zero-Interference Audio & Voice Recording Freeze Mode
  // Completely silences DOM observers, timers, storage writes & Store scans while recording or playing audio
  let audioFreezeActive = false;
  let audioFreezeWatchdog = null;
  let pendingStorageReloadDuringAudio = false;
  let dirPersistDirtyDuringAudio = false;

  const isWhatsAppAudioPlaying = AUDIO.isWhatsAppAudioPlaying;
  const isWhatsAppVoiceRecording = AUDIO.isWhatsAppVoiceRecording;
  const isWhatsAppAudioBusy = AUDIO.isWhatsAppAudioBusy;

  function markMicRecentlyStopped(graceMs) {
    AUDIO.markMicRecentlyStopped(graceMs, () => {
      if (audioFreezeActive) scheduleAudioFreezeCheck();
    });
  }

  // Unified shared utilities & phone-sovereign matching (zero duplication across extension)
  const escapeHtml = U.escapeHtml;
  const isSafeHttpUrl = U.isSafeHttpUrl;
  const cleanOrigin = U.cleanOrigin;
  const normalizeText = U.normalizeText;
  const normalizePhoneDigits = M.normalizePhoneDigits;
  const phonesMatch = M.phonesMatch;
  const buildContactKey = M.buildContactKey;
  const tokenizeName = M.tokenizeName;
  const namesMatch = M.namesMatch;
  const contactMatchesTarget = M.contactMatchesTarget;

  function claimMatchesContact(claim, contactName, contactPhone) {
    if (!claim) return false;
    if (
      contactMatchesTarget(
        claim.clientName,
        claim.normalizedPhone || claim.clientPhone,
        contactName,
        contactPhone
      )
    ) {
      return true;
    }
    if (claim.whatsappAlias || claim.whatsappPhone || claim.normalizedWhatsappPhone) {
      if (
        contactMatchesTarget(
          claim.whatsappAlias || '',
          claim.normalizedWhatsappPhone || claim.whatsappPhone || '',
          contactName,
          contactPhone
        )
      ) {
        return true;
      }
    }
    if (Array.isArray(claim.extraNormalizedPhones)) {
      for (const extraPhone of claim.extraNormalizedPhones) {
        if (extraPhone && contactMatchesTarget('', extraPhone, contactName, contactPhone)) {
          return true;
        }
      }
    }
    return false;
  }

  function findManualAttendanceForContact(name, phone) {
    const entries = Object.values(cachedManualAttendance || {});
    for (const att of entries) {
      if (!att) continue;
      if (contactMatchesTarget(att.name, att.phone, name, phone)) {
        return att;
      }
    }
    return null;
  }

  function getManualAttendanceKeysForContact(name, phone) {
    const keys = [];
    for (const [k, att] of Object.entries(cachedManualAttendance || {})) {
      if (att && contactMatchesTarget(att.name, att.phone, name, phone)) {
        keys.push(k);
      }
    }
    const direct = buildContactKey(name, phone);
    if (direct && !keys.includes(direct)) keys.push(direct);
    const byName = normalizeText(name) ? 'n:' + normalizeText(name) : '';
    if (byName && !keys.includes(byName)) keys.push(byName);
    return keys;
  }

  function getLabelsForContact(name, phone, claim) {
    const foundIds = new Set();

    const checkKey = (k) => {
      if (!k) return;
      const arr = cachedContactLabels[k];
      if (Array.isArray(arr)) arr.forEach((id) => foundIds.add(id));
    };

    checkKey(buildContactKey(name, phone));
    if (name) checkKey('n:' + normalizeText(name));
    if (claim) {
      checkKey(buildContactKey(claim.clientName, claim.normalizedPhone || claim.clientPhone));
      if (claim.clientName) checkKey('n:' + normalizeText(claim.clientName));
      if (claim.whatsappAlias || claim.whatsappPhone) {
        checkKey(
          buildContactKey(
            claim.whatsappAlias || '',
            claim.normalizedWhatsappPhone || claim.whatsappPhone || ''
          )
        );
        if (claim.whatsappAlias) checkKey('n:' + normalizeText(claim.whatsappAlias));
      }
    }

    // Also cross-match via contactDirectory so phone-saved labels match name-only rows
    for (const [dirKey, entry] of Object.entries(cachedContactDirectory || {})) {
      if (!entry) continue;
      if (contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        checkKey(dirKey);
      }
    }

    return cachedLabels.filter((lbl) => foundIds.has(lbl.id));
  }

  function getRemindersForContact(name, phone, claim) {
    return cachedReminders.filter((rem) => {
      if (!rem || rem.completed) return false;
      if (claim && rem.protocol && rem.protocol === claim.protocol) return true;
      const key = buildContactKey(name, phone);
      if (key && rem.contactKey === key) return true;
      if (name && namesMatch(rem.clientName, name)) return true;
      return false;
    });
  }

  function getLocalNotesForContact(name, phone) {
    const collected = [];
    const seenIds = new Set();

    const addBucket = (k) => {
      if (!k) return;
      const arr = cachedLocalNotes[k];
      if (!Array.isArray(arr)) return;
      arr.forEach((n) => {
        if (!n || seenIds.has(n.id)) return;
        seenIds.add(n.id);
        collected.push(n);
      });
    };

    addBucket(buildContactKey(name, phone));
    if (name) addBucket('n:' + normalizeText(name));

    for (const [dirKey, entry] of Object.entries(cachedContactDirectory || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        addBucket(dirKey);
      }
    }

    return collected.sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );
  }

  function saveLocalNoteForContact(name, phone, text) {
    const key = buildContactKey(name, phone);
    if (!key || !text) return;
    saveContactDirectoryEntry(name, phone);
    const noteObj = {
      id: 'ln-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      text: String(text).trim().slice(0, 1000),
      actor: 'Nota local (WhatsApp)',
    };
    const prev = Array.isArray(cachedLocalNotes[key]) ? cachedLocalNotes[key] : [];
    const nextNotes = {
      ...cachedLocalNotes,
      [key]: [noteObj, ...prev].slice(0, 20),
    };
    cachedLocalNotes = nextNotes;
    chrome.storage.local.set({ localNotes: nextNotes });
  }

  function showToast(msg) {
    const existing = document.querySelector('.sf-toast');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.className = 'sf-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function getHeaderEl() {
    return (
      document.querySelector('#main header') ||
      document.querySelector('[data-testid="conversation-header"]')
    );
  }

  const INVALID_CONTACT_PHRASES = [
    'clique para mostrar os dados do contato',
    'clique para dados do contato',
    'click here for contact info',
    'dados do contato',
    'dados do grupo',
    'contact info',
    'group info',
    'conta comercial',
    'business account',
    'perfil comercial',
    'visto por ultimo',
    'last seen',
    'gravando audio',
    'recording audio',
    'pesquisar',
    'mais opcoes',
  ];

  const INVALID_CONTACT_EXACT = new Set([
    'online',
    'digitando',
    'typing',
    'sinistro',
    'menu',
    'ligar',
    'video',
    'chamada',
    'search',
    'buscar',
    'etiquetas',
    'msgs',
    'mensagens',
    'anotacoes',
    'copiar contato',
    'aguardando cliente',
    'respondido',
    'voltar p novo',
    'voltar para novo',
    'nao monitorar',
    'ignorar crm',
    'fora do crm',
    'assinatura',
    'baixar midias',
    'abrir sinistro',
    'finalizar',
    'finalizar atendimento',
    'nota retorno',
    'atendimento',
    'adicionar atendimento',
    'alimentar fila',
  ]);

  function isInvalidContactText(raw) {
    const n = normalizeText(raw);
    if (!n || n.length < 2) return true;
    if (INVALID_CONTACT_EXACT.has(n)) return true;
    return INVALID_CONTACT_PHRASES.some((phrase) => n.includes(phrase));
  }

  function formatPhoneDisplay(rawDigits) {
    const digits = String(rawDigits || '').replace(/\\D/g, '');
    if (digits.length < 8) return '';
    // Brazilian format: 55 + DDD (2) + 8 or 9 digits
    let local = digits;
    if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
      local = digits.slice(2);
    }
    if (local.length === 11) {
      return '(' + local.slice(0, 2) + ') ' + local.slice(2, 7) + '-' + local.slice(7);
    }
    if (local.length === 10) {
      return '(' + local.slice(0, 2) + ') ' + local.slice(2, 6) + '-' + local.slice(6);
    }
    if (digits.length >= 10) {
      return '+' + digits;
    }
    return digits;
  }

  function extractPhoneAndTypeFromMainMessages() {
    const mainEl = document.getElementById('main');
    if (!mainEl) return { phone: '', isGroup: false };

    const msgNodes = mainEl.querySelectorAll('[data-id]');
    // Scan from newest messages backwards for fastest hit
    for (let i = msgNodes.length - 1; i >= 0; i--) {
      const dataId = msgNodes[i].getAttribute('data-id') || '';
      if (!dataId) continue;
      if (dataId.includes('@g.us')) {
        return { phone: '', isGroup: true };
      }
      const match = dataId.match(/(?:true|false)_(\\d{10,15})@c\\.us/);
      if (match && match[1]) {
        return { phone: formatPhoneDisplay(match[1]), isGroup: false };
      }
    }
    return { phone: '', isGroup: false };
  }

  function extractPhoneFromDrawerEl(drawerEl) {
    if (!drawerEl) return '';
    const text = drawerEl.innerText || '';
    const brRegex = /\\+?55\\s*(?:\\(?\\d{2}\\)?\\s*)?9?\\d{4}[-\\s]?\\d{4}/g;
    const brMatches = text.match(brRegex);
    if (brMatches && brMatches.length > 0) {
      return formatPhoneDisplay(brMatches[0]);
    }
    const genericRegex = /(?:\\(?\\d{2}\\)?\\s*)(?:9?\\d{4}[-\\s]?\\d{4})/;
    const gm = text.match(genericRegex);
    if (gm && gm[0]) {
      return formatPhoneDisplay(gm[0]);
    }
    const intlRegex = /\\+\\d{1,3}\\s*(?:\\(?\\d{1,4}\\)?\\s*)?\\d{3,5}[-\\s]?\\d{3,5}/;
    const im = text.match(intlRegex);
    if (im && im[0]) {
      return im[0].trim();
    }
    return '';
  }

  function findKnownPhoneByName(name) {
    if (!name || isInvalidContactText(name)) return '';
    for (const claim of cachedClaims) {
      if (claim && claim.clientPhone && namesMatch(claim.clientName, name)) {
        return formatPhoneDisplay(claim.clientPhone) || claim.clientPhone;
      }
    }
    for (const att of Object.values(cachedManualAttendance || {})) {
      if (att && att.phone && namesMatch(att.name, name)) {
        return formatPhoneDisplay(att.phone) || att.phone;
      }
    }
    for (const entry of Object.values(cachedContactDirectory || {})) {
      if (entry && entry.phone && namesMatch(entry.name, name)) {
        return formatPhoneDisplay(entry.phone) || entry.phone;
      }
    }
    return '';
  }

  function isActiveChatGroup() {
    const msgProbe = extractPhoneAndTypeFromMainMessages();
    if (msgProbe.isGroup) return true;

    const header = getHeaderEl();
    if (!header) return false;

    // 1. Native group avatar icons in header
    if (
      header.querySelector(
        '[data-icon="default-group"], [data-icon="default-group-refreshed"], [data-testid="default-group"], [data-icon="default-community"], [data-icon="community"]'
      )
    ) {
      return true;
    }

    // 2. Subtitle text indicating group info or comma-separated members list
    const headerText = normalizeText(header.innerText || '');
    if (
      headerText.includes('dados do grupo') ||
      headerText.includes('group info') ||
      headerText.includes('participantes') ||
      headerText.includes('comunidade') ||
      headerText.includes('grupo de avisos')
    ) {
      return true;
    }

    // Check secondary subtitle spans for member lists like "Joao, Maria, Voce"
    const subtitleSpans = header.querySelectorAll('span[title], span[dir="auto"]');
    for (let i = 0; i < subtitleSpans.length; i++) {
      if (subtitleSpans[i].closest('#' + CLUSTER_ID)) continue;
      const txt = normalizeText(
        subtitleSpans[i].getAttribute('title') || subtitleSpans[i].textContent || ''
      );
      if (
        txt.includes(', voce') ||
        txt.includes(', you') ||
        (txt.split(',').length >= 3 && !txt.includes('visto por ultimo'))
      ) {
        return true;
      }
    }

    return false;
  }

  function extractActiveContact() {
    const header = getHeaderEl();
    if (!header) return null;

    let rawTitle = '';

    // 1. Prefer explicit conversation title testid
    const explicitTitle = header.querySelector('[data-testid="conversation-info-header-chat-title"]');
    if (explicitTitle) {
      const candidate = (explicitTitle.getAttribute('title') || explicitTitle.textContent || '').trim();
      if (candidate && !isInvalidContactText(candidate)) {
        rawTitle = candidate;
      }
    }

    // 2. Scan header spans in DOM order, strictly skipping our CRM cluster, buttons, and hint/status strings
    if (!rawTitle) {
      const spans = header.querySelectorAll('span[dir="auto"], span[title]');
      for (const sp of spans) {
        if (sp.closest('#' + CLUSTER_ID)) continue;
        if (sp.closest('button')) continue;
        if (sp.querySelector('svg')) continue;
        const candidate = (sp.getAttribute('title') || sp.textContent || '').trim();
        if (!candidate || isInvalidContactText(candidate)) continue;
        // Skip timestamps like 14:22
        if (/^\\d{1,2}:\\d{2}$/.test(candidate)) continue;
        rawTitle = candidate;
        break;
      }
    }

    const phoneRegex = /(?:\\+?55\\s*)?(?:\\(?\\d{2}\\)?\\s*)?(?:9?\\d{4}[-\\s]?\\d{4})/;
    const isTitlePhone = Boolean(rawTitle && phoneRegex.test(rawTitle) && normalizePhoneDigits(rawTitle).length >= 8);

    // Tier 1: Extract exact phone from #main [data-id] (@c.us) — works even when header only shows saved name!
    const msgProbe = extractPhoneAndTypeFromMainMessages();
    let detectedPhone = msgProbe.phone || '';

    // Tier 2: Check header text (for unsaved contacts or phone shown in subtitle)
    if (!detectedPhone) {
      const headerCloneText = (header.innerText || '').trim();
      const headerMatch = headerCloneText.match(phoneRegex);
      if (headerMatch) {
        detectedPhone = formatPhoneDisplay(headerMatch[0]) || headerMatch[0].trim();
      }
    }

    // Tier 3: Check currently open Contact Info drawer
    if (!detectedPhone) {
      const drawer =
        document.querySelector('[data-testid="contact-info-drawer"]') ||
        document.querySelector('section[aria-label*="Dados do contato" i]') ||
        document.querySelector('aside');
      if (drawer) {
        detectedPhone = extractPhoneFromDrawerEl(drawer);
      }
    }

    // Tier 4 (sync cache): Look up previously captured phone for this name
    const cleanName = isTitlePhone ? '' : rawTitle;
    if (!detectedPhone && cleanName) {
      detectedPhone = findKnownPhoneByName(cleanName);
    }

    const finalPhone = detectedPhone || (isTitlePhone ? formatPhoneDisplay(rawTitle) || rawTitle : '');

    if (!cleanName && !finalPhone) return null;

    return {
      nome: cleanName,
      telefone: finalPhone,
    };
  }

  // Async Tier 0 (Store Bridge) + Tier 5 (Drawer fallback): resolve real phone reliably
  async function resolveActiveContactWithPhoneAsync() {
    const initial = extractActiveContact() || { nome: '', telefone: '' };
    const headerAvatar = extractAvatarUrlFromElement(getHeaderEl());
    if (headerAvatar && initial.nome) {
      cacheAvatarUrl(initial.nome, initial.telefone, headerAvatar);
    }
    if (initial.telefone) {
      if (initial.nome) {
        saveContactDirectoryEntry(
          initial.nome,
          initial.telefone,
          headerAvatar ? { avatarUrl: headerAvatar } : undefined
        );
      }
      return initial;
    }

    // Tier 0A: Query active chat in WhatsApp Web's internal Store via window.postMessage
    try {
      const storeRes = await requestWaStore('GET_ACTIVE_CHAT', {}, 1800);
      if (storeRes && storeRes.ok && storeRes.chat) {
        const formattedPhone = storeRes.chat.phone
          ? formatPhoneDisplay(storeRes.chat.phone) || storeRes.chat.phone
          : '';
        const resolvedName = initial.nome || storeRes.chat.name || '';
        const resolvedAvatar = storeRes.chat.avatarUrl || headerAvatar || '';
        if (resolvedAvatar && (resolvedName || formattedPhone)) {
          cacheAvatarUrl(resolvedName, formattedPhone, resolvedAvatar);
        }
        if (formattedPhone) {
          if (resolvedName) {
            saveContactDirectoryEntry(
              resolvedName,
              formattedPhone,
              resolvedAvatar ? { avatarUrl: resolvedAvatar } : undefined
            );
          }
          return { nome: resolvedName, telefone: formattedPhone };
        }
      }
    } catch {
      // Continue to Tier 0B
    }

    // Tier 0B: Query ContactCollection / ChatCollection by visible name (catches @lid contacts)
    if (initial.nome) {
      try {
        const byNameRes = await requestWaStore(
          'RESOLVE_CONTACT',
          { name: initial.nome },
          1400
        );
        if (byNameRes && byNameRes.ok && byNameRes.chat && byNameRes.chat.phone) {
          const formattedPhone =
            formatPhoneDisplay(byNameRes.chat.phone) || byNameRes.chat.phone;
          const resolvedAvatar = byNameRes.chat.avatarUrl || headerAvatar || '';
          if (resolvedAvatar) cacheAvatarUrl(initial.nome, formattedPhone, resolvedAvatar);
          saveContactDirectoryEntry(
            initial.nome,
            formattedPhone,
            resolvedAvatar ? { avatarUrl: resolvedAvatar } : undefined
          );
          return { nome: initial.nome, telefone: formattedPhone };
        }
      } catch {
        // Continue to local caches & drawer fallback
      }

      // Tier 0C: Check local directory / manual attendance / synced active claims
      const dirMatch = findDirectoryEntryForContact(initial.nome, '');
      if (dirMatch && dirMatch.phone) {
        return {
          nome: initial.nome,
          telefone: formatPhoneDisplay(dirMatch.phone) || dirMatch.phone,
        };
      }
      const manualMatch = findManualAttendanceForContact(initial.nome, '');
      if (manualMatch && manualMatch.phone) {
        return {
          nome: initial.nome,
          telefone: formatPhoneDisplay(manualMatch.phone) || manualMatch.phone,
        };
      }
      const claimMatch = cachedClaims.find((c) => claimMatchesContact(c, initial.nome, ''));
      if (claimMatch && (claimMatch.whatsappPhone || claimMatch.clientPhone)) {
        const claimPhone = claimMatch.whatsappPhone || claimMatch.clientPhone;
        return {
          nome: initial.nome,
          telefone: formatPhoneDisplay(claimPhone) || claimPhone,
        };
      }
    }

    return new Promise((resolve) => {
      const header = getHeaderEl();
      if (!header) {
        resolve(initial);
        return;
      }

      const alreadyHadDrawer = Boolean(
        document.querySelector('[data-testid="contact-info-drawer"]') ||
          document.querySelector('section[aria-label*="Dados do contato" i]')
      );

      // Click the contact info trigger in #main header (title area)
      const clickableTitle =
        header.querySelector('[data-testid="conversation-info-header-chat-title"]') ||
        header.querySelector('div[role="button"]') ||
        header.querySelector('span[dir="auto"]');

      if (!clickableTitle || clickableTitle.closest('#' + CLUSTER_ID)) {
        resolve(initial);
        return;
      }

      clickableTitle.click();

      let attempts = 0;
      const poll = () => {
        attempts++;
        const drawer =
          document.querySelector('[data-testid="contact-info-drawer"]') ||
          document.querySelector('section[aria-label*="Dados do contato" i]') ||
          document.querySelector('aside');
        const foundPhone = drawer ? extractPhoneFromDrawerEl(drawer) : '';

        if (foundPhone || attempts >= 10) {
          if (!alreadyHadDrawer && drawer) {
            const closeBtn =
              drawer.querySelector('button[aria-label*="Fechar" i]') ||
              drawer.querySelector('button[aria-label*="Close" i]') ||
              drawer.querySelector('[data-icon="x"]')?.closest('button');
            if (closeBtn) closeBtn.click();
          }

          const finalContact = {
            nome: initial.nome,
            telefone: foundPhone || initial.telefone || '',
          };
          if (finalContact.nome && finalContact.telefone) {
            saveContactDirectoryEntry(finalContact.nome, finalContact.telefone);
          }
          resolve(finalContact);
          return;
        }
        setTimeout(poll, 120);
      };

      setTimeout(poll, 160);
    });
  }

  // === Resilient WhatsApp Web / Business Web Chat Row Helpers ===
  function getChatListRows(paneSide) {
    if (!paneSide) return [];

    // WhatsApp Web Business (2025/2026) uses role="row" inside role="grid"
    let rawRows = Array.from(paneSide.querySelectorAll('[role="row"]'));
    if (rawRows.length === 0) {
      rawRows = Array.from(paneSide.querySelectorAll('[role="listitem"]'));
    }
    if (rawRows.length === 0) {
      rawRows = Array.from(paneSide.querySelectorAll('[data-testid="cell-frame-container"]'));
    }
    if (rawRows.length === 0) {
      const listContainer =
        paneSide.querySelector('[role="grid"]') ||
        paneSide.querySelector('[role="list"]') ||
        paneSide.querySelector('[aria-label*="Lista de conversas" i]') ||
        paneSide.querySelector('[aria-label*="Chat list" i]');
      if (listContainer) {
        rawRows = Array.from(listContainer.children).filter(
          (el) => el.querySelector('span[title], span[dir="auto"]')
        );
      }
    }
    if (rawRows.length === 0) {
      rawRows = Array.from(paneSide.querySelectorAll('div[style*="translateY"], div[style*="translate3d"]')).filter(
        (el) => Boolean(el.querySelector('span[title]'))
      );
    }

    const seenWrappers = new Set();
    const results = [];

    for (const row of rawRows) {
      // Walk up at most 2 levels to find the positioned virtualized wrapper (with translateY)
      let wrapper = row;
      let cursor = row;
      for (let depth = 0; depth < 3; depth++) {
        if (!cursor || cursor === paneSide) break;
        const styleAttr = cursor.getAttribute('style') || '';
        if (styleAttr.includes('translateY') || styleAttr.includes('translate3d')) {
          wrapper = cursor;
          break;
        }
        const parent = cursor.parentElement;
        if (parent && (parent.getAttribute('role') === 'grid' || parent.getAttribute('role') === 'list')) {
          wrapper = cursor;
          break;
        }
        cursor = parent;
      }

      if (!seenWrappers.has(wrapper)) {
        seenWrappers.add(wrapper);
        results.push({ row, wrapper });
      }
    }

    return results;
  }

  function extractRowTitle(row) {
    const titleBox = row.querySelector('[data-testid="cell-frame-title"]');
    if (titleBox) {
      const sp = titleBox.querySelector('span[title]') || titleBox.querySelector('span[dir="auto"]');
      const txt = sp ? (sp.getAttribute('title') || sp.textContent || '').trim() : (titleBox.textContent || '').trim();
      if (txt) return txt;
    }

    const candidates = row.querySelectorAll('span[dir="auto"][title], span[title]');
    const secondary = row.querySelector('[data-testid="cell-frame-secondary"]');
    for (const el of candidates) {
      if (secondary && secondary.contains(el)) continue;
      if (el.closest('.sf-row-badges')) continue;
      const val = (el.getAttribute('title') || el.textContent || '').trim();
      if (!val) continue;
      // Ignore pure timestamps like 09:34
      if (/^\\d{1,2}:\\d{2}$/.test(val)) continue;
      return val;
    }

    // Fallback to first gridcell text line
    const gridCell = row.querySelector('[role="gridcell"]');
    if (gridCell) {
      const firstSpan = gridCell.querySelector('span[dir="auto"]');
      if (firstSpan && !firstSpan.closest('.sf-row-badges')) {
        return (firstSpan.textContent || '').trim();
      }
    }
    return '';
  }

  function findRowBadgeHost(row) {
    const secondary = row.querySelector('[data-testid="cell-frame-secondary"]');
    if (secondary && secondary.parentElement) return secondary.parentElement;

    const gridCell = row.querySelector('[role="gridcell"]');
    if (gridCell && gridCell.parentElement) return gridCell.parentElement;

    const titleEl = row.querySelector('span[dir="auto"][title], span[title]');
    if (titleEl && titleEl.parentElement && titleEl.parentElement.parentElement) {
      return titleEl.parentElement.parentElement;
    }
    return null;
  }

  function parseTodayTimeToMs(timeStr) {
    const m = String(timeStr || '').trim().match(/^(\\d{1,2}):(\\d{2})$/);
    if (!m) return null;
    const hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    if (hh > 23 || mm > 59) return null;
    const d = new Date();
    d.setHours(hh, mm, 0, 0);
    const ms = d.getTime();
    return ms <= Date.now() ? ms : null;
  }

  function normalizeTimeLabelToken(timeStr) {
    return String(timeStr || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/\\.$/, '');
  }

  const WA_WEEKDAY_MAP = {
    domingo: 0,
    dom: 0,
    sunday: 0,
    sun: 0,
    'segunda-feira': 1,
    segunda: 1,
    seg: 1,
    monday: 1,
    mon: 1,
    'terca-feira': 2,
    terca: 2,
    ter: 2,
    tuesday: 2,
    tue: 2,
    'quarta-feira': 3,
    quarta: 3,
    qua: 3,
    wednesday: 3,
    wed: 3,
    'quinta-feira': 4,
    quinta: 4,
    qui: 4,
    thursday: 4,
    thu: 4,
    'sexta-feira': 5,
    sexta: 5,
    sex: 5,
    friday: 5,
    fri: 5,
    sabado: 6,
    sab: 6,
    saturday: 6,
    sat: 6,
  };

  function parseWhatsAppTimeToMs(timeStr) {
    const todayMs = parseTodayTimeToMs(timeStr);
    if (todayMs) return todayMs;
    const tok = normalizeTimeLabelToken(timeStr);
    if (!tok) return null;

    const now = new Date();
    if (tok === 'ontem' || tok === 'yesterday') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0, 0);
      return d.getTime();
    }

    if (Object.prototype.hasOwnProperty.call(WA_WEEKDAY_MAP, tok)) {
      const targetDow = WA_WEEKDAY_MAP[tok];
      const todayDow = now.getDay();
      let diffDays = (todayDow - targetDow + 7) % 7;
      if (diffDays === 0) diffDays = 7; // WhatsApp only prints weekday names for previous days
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffDays, 12, 0, 0, 0);
      return d.getTime();
    }

    const dm = tok.match(/^(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?$/);
    if (dm) {
      const day = parseInt(dm[1], 10);
      const month = parseInt(dm[2], 10);
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        let year = now.getFullYear();
        if (dm[3]) {
          const rawY = parseInt(dm[3], 10);
          year = rawY < 100 ? 2000 + rawY : rawY;
        }
        let d = new Date(year, month - 1, day, 12, 0, 0, 0);
        if (!dm[3] && d.getTime() > now.getTime() + 86400000) {
          d = new Date(year - 1, month - 1, day, 12, 0, 0, 0);
        }
        if (d.getDate() === day && d.getMonth() === month - 1) {
          return d.getTime();
        }
      }
    }

    return null;
  }

  function isPastDayTimeLabel(timeStr) {
    const tok = normalizeTimeLabelToken(timeStr);
    if (!tok) return false;
    if (tok === 'ontem' || tok === 'yesterday') return true;
    if (Object.prototype.hasOwnProperty.call(WA_WEEKDAY_MAP, tok)) return true;
    const dm = tok.match(/^(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?$/);
    if (dm) {
      const now = new Date();
      const day = parseInt(dm[1], 10);
      const month = parseInt(dm[2], 10);
      const year = dm[3]
        ? (parseInt(dm[3], 10) < 100 ? 2000 + parseInt(dm[3], 10) : parseInt(dm[3], 10))
        : now.getFullYear();
      const isToday = day === now.getDate() && month === now.getMonth() + 1 && year === now.getFullYear();
      return !isToday;
    }
    return false;
  }

  function getPastDayEndMs(timeStr) {
    if (!isPastDayTimeLabel(timeStr)) return 0;
    const ms = parseWhatsAppTimeToMs(timeStr);
    if (!ms) return 0;
    const d = new Date(ms);
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }

  function findStoreChatForContact(name, phone) {
    if (!Array.isArray(storeChatFeedCache) || storeChatFeedCache.length === 0) return null;
    if (!name && !phone) return null;
    for (let i = 0; i < storeChatFeedCache.length; i++) {
      const ch = storeChatFeedCache[i];
      if (ch && contactMatchesTarget(name, phone, ch.name || '', ch.phone || '')) {
        return ch;
      }
    }
    return null;
  }

  function isValidAvatarUrl(raw) {
    const url = String(raw || '').trim();
    if (!url || failedAvatarUrls.has(url)) return false;
    if (url.startsWith('data:image/svg')) return false;
    return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('blob:');
  }

  function extractAvatarUrlFromElement(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return '';
    const imgs = container.querySelectorAll('img[src]');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (!img) continue;
      if (img.closest('.sf-row-badges') || img.closest('#' + CLUSTER_ID)) continue;
      const cls = String(img.className || '');
      if (cls.includes('emoji')) continue;
      const src = img.getAttribute('src') || img.src || '';
      if (!isValidAvatarUrl(src)) continue;
      if (src.includes('static.whatsapp.net') && src.includes('emoji')) continue;
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (w > 0 && w < 22 && h > 0 && h < 22) continue;
      return src;
    }
    return '';
  }

  function cacheAvatarUrl(name, phone, url) {
    if (!isValidAvatarUrl(url)) return;
    const key = buildContactKey(name, phone);
    if (key) avatarRuntimeCache.set(key, url);
    const byName = normalizeText(name) ? 'n:' + normalizeText(name) : '';
    if (byName) avatarRuntimeCache.set(byName, url);
    const digits = normalizePhoneDigits(phone);
    if (digits.length >= 8) avatarRuntimeCache.set('p:' + digits, url);
  }

  function lookupCachedAvatarUrl(name, phone, dirEntry) {
    const candidates = [];
    const directKey = buildContactKey(name, phone);
    if (directKey) candidates.push(avatarRuntimeCache.get(directKey));
    const digits = normalizePhoneDigits(phone);
    if (digits.length >= 8) candidates.push(avatarRuntimeCache.get('p:' + digits));
    const byName = normalizeText(name) ? 'n:' + normalizeText(name) : '';
    if (byName) candidates.push(avatarRuntimeCache.get(byName));
    if (dirEntry && dirEntry.avatarUrl) candidates.push(dirEntry.avatarUrl);
    for (let i = 0; i < candidates.length; i++) {
      if (isValidAvatarUrl(candidates[i])) return candidates[i];
    }
    return '';
  }

  function sanitizePreviewText(raw) {
    return String(raw || '')
      .replace(
        /(?:wds-ic|status|msg)-(?:read|dblcheck|check|sent|delivered|clock|pending|time|audio|image|video|document|sticker|ptt|mic|camera|gif|contact|location)(?:-(?:filled|outline|blue|gray|grey|dark|light|16|24))?/gi,
        ' '
      )
      .replace(/\\s+/g, ' ')
      .trim();
  }

  function previewLooksLikeMySignature(previewText) {
    const clean = sanitizePreviewText(previewText);
    if (!clean) return false;
    if (/^(você|voce|you)\\s*:/i.test(clean)) return true;
    const sigRaw =
      cachedSignatureConfig && cachedSignatureConfig.text
        ? String(cachedSignatureConfig.text).trim()
        : '';
    if (sigRaw) {
      const escapedSig = sigRaw.replace(/[.*+?^$()|[\\]\\\\]/g, '\\\\$&');
      const sigRe = new RegExp('^\\\\*?' + escapedSig + '\\\\*?\\\\s*:', 'i');
      if (sigRe.test(clean)) return true;
    }
    return false;
  }

  function rowHasOutgoingStatusIcon(row) {
    if (!row || typeof row.querySelector !== 'function') return false;
    if (
      row.querySelector(
        '[data-icon="status-check"], [data-icon="status-dblcheck"], [data-icon="status-time"], [data-icon="msg-check"], [data-icon="msg-dblcheck"], [data-icon="msg-time"], [data-testid="msg-check"], [data-testid="msg-dblcheck"], [data-icon^="wds-ic-read" i], [data-icon^="wds-ic-dblcheck" i], [data-icon^="wds-ic-check" i], [data-icon^="wds-ic-sent" i], [data-icon^="wds-ic-delivered" i], [data-icon^="wds-ic-pending" i], [data-icon^="wds-ic-clock" i], [data-icon*="dblcheck" i], [data-icon*="status-check" i]'
      )
    ) {
      return true;
    }
    const svgTitles = row.querySelectorAll('svg title');
    for (let i = 0; i < svgTitles.length; i++) {
      const t = (svgTitles[i].textContent || '').trim().toLowerCase();
      if (/^(wds-ic-|status-|msg-)(read|dblcheck|check|sent|delivered|clock|pending|time)/.test(t)) {
        return true;
      }
    }
    return false;
  }

  function extractRowMetadata(row, rowTitle) {
    let timeText = '';
    const timeEl =
      row.querySelector('[data-testid="cell-frame-primary-detail"]') ||
      row.querySelector('span[dir="auto"]');

    // Search spans for timestamp (e.g. 10:46, Ontem, quinta-feira, 22/11/2026)
    const allSpans = row.querySelectorAll('span, div');
    for (let i = 0; i < allSpans.length; i++) {
      const el = allSpans[i];
      if (el.children.length > 0) continue;
      if (el.closest('.sf-row-badges') || el.closest('svg')) continue;
      const txt = (el.textContent || '').trim();
      if (!txt || txt === rowTitle) continue;
      if (
        /^\\d{1,2}:\\d{2}$/.test(txt) ||
        /^(ontem|yesterday|segunda-feira|terça-feira|quarta-feira|quinta-feira|sexta-feira|sábado|domingo|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})$/i.test(txt)
      ) {
        timeText = txt;
        break;
      }
    }
    if (!timeText && timeEl) {
      const cand = (timeEl.textContent || '').trim();
      if (/^\\d{1,2}:\\d{2}$/.test(cand)) timeText = cand;
    }

    const unreadBadgeEl =
      row.querySelector('[data-testid="icon-unread-count"]') ||
      row.querySelector('[data-icon="unread-count"]') ||
      row.querySelector('[aria-label*="não lida" i]') ||
      row.querySelector('[aria-label*="nao lida" i]') ||
      row.querySelector('[aria-label*="não lido" i]') ||
      row.querySelector('[aria-label*="unread" i]');
    const rawCount = unreadBadgeEl ? (unreadBadgeEl.textContent || '').replace(/\\D/g, '') : '';
    const unreadCount = unreadBadgeEl ? (rawCount ? parseInt(rawCount, 10) : 1) : 0;

    // Detect outgoing tick BEFORE stripping SVG nodes
    const hasOutgoingCheck = rowHasOutgoingStatusIcon(row);

    let preview = '';
    const secondary = row.querySelector('[data-testid="cell-frame-secondary"]');
    if (secondary) {
      const clone = secondary.cloneNode(true);
      clone
        .querySelectorAll('.sf-row-badges, svg, title, [data-icon], [data-testid="icon-unread-count"]')
        .forEach((n) => n.remove());
      preview = sanitizePreviewText(clone.textContent || '');
    }
    if (!preview) {
      const titleSpans = row.querySelectorAll('span[dir="ltr"][title], span[dir="auto"]');
      for (const sp of titleSpans) {
        if (sp.closest('.sf-row-badges') || sp.closest('svg')) continue;
        if (unreadBadgeEl && (sp === unreadBadgeEl || unreadBadgeEl.contains(sp))) continue;
        const cloneSp = sp.cloneNode(true);
        if (cloneSp.querySelectorAll) {
          cloneSp.querySelectorAll('svg, title, [data-icon]').forEach((n) => n.remove());
        }
        const txt = sanitizePreviewText(sp.getAttribute('title') || cloneSp.textContent || '');
        if (!txt || txt === rowTitle || txt === timeText) continue;
        if (/^\\d{1,2}:\\d{2}$/.test(txt)) continue;
        if (/^\\d+$/.test(txt) && txt.length <= 3) continue;
        preview = txt;
        break;
      }
    }
    if (preview.length > 90) preview = preview.slice(0, 88) + '…';

    const isFromMe = hasOutgoingCheck || previewLooksLikeMySignature(preview);
    const avatarUrl = extractAvatarUrlFromElement(row);

    return {
      timeText,
      preview,
      isFromMe,
      unreadCount,
      avatarUrl,
    };
  }

  function extractLatestMainMessageMeta() {
    const mainEl = document.getElementById('main');
    if (!mainEl) return null;

    const extractFromNode = (node, dataId) => {
      const isFromMe =
        (dataId && dataId.startsWith('true_')) ||
        Boolean(node.classList && node.classList.contains('message-out')) ||
        Boolean(node.closest && node.closest('.message-out'));
      const textEl =
        node.querySelector('.selectable-text span') ||
        node.querySelector('[data-testid="msg-text"]') ||
        node.querySelector('span[dir="ltr"]');
      const preview = textEl ? sanitizePreviewText(textEl.textContent || '').slice(0, 88) : '';
      let timeText = '';
      const metaSpans = node.querySelectorAll('span[dir="auto"], div[data-pre-plain-text]');
      for (let j = metaSpans.length - 1; j >= 0; j--) {
        const pre = metaSpans[j].getAttribute('data-pre-plain-text') || '';
        if (pre) {
          const tm = pre.match(/\\[(\\d{1,2}:\\d{2})/);
          if (tm && tm[1]) {
            timeText = tm[1];
            break;
          }
        }
        const t = (metaSpans[j].textContent || '').trim();
        if (/^\\d{1,2}:\\d{2}$/.test(t)) {
          timeText = t;
          break;
        }
      }
      return { isFromMe: isFromMe || previewLooksLikeMySignature(preview), preview, timeText };
    };

    const msgNodes = mainEl.querySelectorAll('[data-id]');
    for (let i = msgNodes.length - 1; i >= 0; i--) {
      const node = msgNodes[i];
      const dataId = node.getAttribute('data-id') || '';
      if (
        !dataId.includes('@c.us') &&
        !dataId.includes('@lid') &&
        !dataId.includes('@s.whatsapp.net')
      ) {
        continue;
      }
      return extractFromNode(node, dataId);
    }

    const bubbleNodes = mainEl.querySelectorAll('.message-in, .message-out');
    if (bubbleNodes.length > 0) {
      return extractFromNode(bubbleNodes[bubbleNodes.length - 1], '');
    }
    return null;
  }

  function buildMessageSignature(preview, timeText) {
    const p = normalizeText(sanitizePreviewText(preview || '')).slice(0, 60);
    const t = String(timeText || '').trim().toLowerCase();
    if (!p && !t) return '';
    return p + '|' + t;
  }

  function clearStoreFeedUnreadForContact(name, phone) {
    if (!Array.isArray(storeChatFeedCache) || storeChatFeedCache.length === 0) return;
    for (let i = 0; i < storeChatFeedCache.length; i++) {
      const ch = storeChatFeedCache[i];
      if (ch && ch.unreadCount > 0 && contactMatchesTarget(name, phone, ch.name || '', ch.phone || '')) {
        ch.unreadCount = 0;
      }
    }
  }

  function clearContactUnreadLocallyAndNotify(name, phone) {
    clearStoreFeedUnreadForContact(name, phone);
    const keysToClear = getManualAttendanceKeysForContact(name, phone);
    cachedClaims.forEach((claim) => {
      if (claimMatchesContact(claim, name, phone) && claim.protocol) {
        if (!keysToClear.includes(claim.protocol)) keysToClear.push(claim.protocol);
      }
    });
    const presentKeys = keysToClear.filter((k) => Boolean(cachedUnreadMap && cachedUnreadMap[k]));
    if (presentKeys.length === 0) return;
    const nextUnread = { ...cachedUnreadMap };
    presentKeys.forEach((k) => {
      delete nextUnread[k];
    });
    cachedUnreadMap = nextUnread;
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'SF_MARK_KEY_READ', keys: presentKeys });
    }
  }

  // Unified response-time resolver:
  // 1) If broker sent the last message -> awaitingReplySince = null (0m / Respondido)
  // 2) Never let a weaker #pane-side DOM row scan downgrade a Store/Main/Send confirmed reply for the same message
  // 3) If client sent the last message -> always count from the LATEST client message timestamp
  function resolveResponseTimerState(existingDir, input) {
    const source = input.source || 'row';
    const unreadCount = Math.max(0, Number(input.unreadCount || 0));
    const preview = sanitizePreviewText(input.preview || '');
    const timeText = String(input.timeText || '').trim();
    const nextSig = buildMessageSignature(preview, timeText);
    const prevSig = existingDir ? String(existingDir.lastMessageSig || '') : '';
    const prevTimeText = existingDir ? String(existingDir.lastMessageTime || '').trim() : '';
    const prevSource = existingDir ? String(existingDir.lastMessageSource || '') : '';
    const prevFromMe = Boolean(existingDir && existingDir.lastMessageFromMe);
    const prevTimeMs = existingDir ? Number(existingDir.lastMessageTimeMs || 0) : 0;
    const exactTimeMs = input.exactTimeMs && Number(input.exactTimeMs) > 0 ? Number(input.exactTimeMs) : 0;
    const nowMs = Date.now();

    let isFromMe = Boolean(input.isFromMe);

    // Protect confirmed outgoing replies from #pane-side rows where WhatsApp omitted/changed the tick SVG
    if (source === 'row' && !isFromMe && prevFromMe && unreadCount === 0) {
      const sameSig = Boolean(nextSig && prevSig && nextSig === prevSig);
      const sameTime = Boolean(timeText && prevTimeText && timeText === prevTimeText);
      const recentSend = prevSource === 'send' && prevTimeMs > 0 && nowMs - prevTimeMs < 15000;
      const authoritativePrev =
        prevSource === 'store' || prevSource === 'main' || prevSource === 'send';
      if (sameSig || (authoritativePrev && (!nextSig || sameTime)) || recentSend) {
        isFromMe = true;
      }
    }

    const sameClockTime = Boolean(timeText && prevTimeText && timeText === prevTimeText);
    const crossSourceSameMinute = Boolean(
      sameClockTime &&
        prevSource &&
        prevSource !== source &&
        source !== 'send' &&
        !exactTimeMs
    );
    const storeAuthoritativeSameMinute = Boolean(
      sameClockTime &&
        prevSource === 'store' &&
        source !== 'store' &&
        source !== 'send' &&
        !exactTimeMs
    );

    const pastDayLabel = isPastDayTimeLabel(timeText);
    const pastDayEndMs = pastDayLabel ? getPastDayEndMs(timeText) : 0;
    const parsedTimeMs = parseWhatsAppTimeToMs(timeText);

    if (input.suppressed || isFromMe) {
      const rawChanged = Boolean(nextSig && nextSig !== prevSig);
      const messageChanged =
        rawChanged && !crossSourceSameMinute && !storeAuthoritativeSameMinute && Boolean(preview);
      const flippedToMe = !prevFromMe && isFromMe;
      let resolvedTimeMs = exactTimeMs;
      if (!resolvedTimeMs) {
        if (source === 'send') {
          resolvedTimeMs = nowMs;
        } else if (pastDayLabel) {
          // NEVER stamp Date.now() onto a past-day message ("quinta-feira", "ontem", "DD/MM")
          const safePrevMs = prevTimeMs && (!pastDayEndMs || prevTimeMs <= pastDayEndMs) ? prevTimeMs : 0;
          resolvedTimeMs = safePrevMs || parsedTimeMs || 0;
        } else if (input.suppressed && !isFromMe) {
          // Contact manually marked Respondido/Dismissed: preserve real message time without jumping to top
          resolvedTimeMs = parsedTimeMs || prevTimeMs || 0;
        } else if (storeAuthoritativeSameMinute && prevTimeMs > 0) {
          resolvedTimeMs = prevTimeMs;
        } else if ((messageChanged || flippedToMe || !prevTimeMs) && (!sameClockTime || flippedToMe || !prevTimeMs)) {
          if (parsedTimeMs && Math.abs(nowMs - parsedTimeMs) <= 90000 && (messageChanged || flippedToMe)) {
            resolvedTimeMs = nowMs;
          } else {
            resolvedTimeMs = parsedTimeMs || prevTimeMs || nowMs;
          }
        } else {
          resolvedTimeMs = prevTimeMs;
        }
      }
      return {
        lastMessageFromMe: isFromMe,
        awaitingReplySince: null,
        lastDomUnread: 0,
        lastMessageSig:
          storeAuthoritativeSameMinute || crossSourceSameMinute
            ? prevSig || nextSig
            : nextSig || prevSig,
        lastMessageTimeMs: resolvedTimeMs,
        lastMessageSource:
          storeAuthoritativeSameMinute || (isFromMe && source === 'row' && prevSource && !messageChanged)
            ? prevSource
            : source,
      };
    }

    // Client sent the last message (and broker hasn't replied yet):
    // Always track from the LATEST client message timestamp (without cross-source ping-pong or past-day Date.now() pollution).
    let awaitingSince = existingDir ? existingDir.awaitingReplySince || null : null;
    if (exactTimeMs > 0) {
      // Authoritative timestamp from WhatsApp Store: always reflects & self-heals to the real message time
      awaitingSince = exactTimeMs;
    } else if (pastDayLabel) {
      // Past-day label ("quinta-feira", "ontem", "DD/MM"): NEVER stamp Date.now(); self-heal polluted timers!
      if (!awaitingSince || (pastDayEndMs > 0 && awaitingSince > pastDayEndMs)) {
        const safePrevMs = prevTimeMs && (!pastDayEndMs || prevTimeMs <= pastDayEndMs) ? prevTimeMs : 0;
        awaitingSince = safePrevMs || parsedTimeMs || null;
      }
    } else if (!storeAuthoritativeSameMinute) {
      const rawChanged = Boolean(nextSig && nextSig !== prevSig);
      const messageChanged = rawChanged && !crossSourceSameMinute && Boolean(preview);
      const transitionedFromMe = prevFromMe;
      if ((messageChanged && !sameClockTime) || transitionedFromMe || !awaitingSince) {
        if (parsedTimeMs && Math.abs(nowMs - parsedTimeMs) <= 90000 && (messageChanged || transitionedFromMe)) {
          awaitingSince = nowMs;
        } else {
          awaitingSince = parsedTimeMs || prevTimeMs || nowMs;
        }
      }
    }

    const safePrevForReturn =
      pastDayLabel && pastDayEndMs > 0 && prevTimeMs > pastDayEndMs ? 0 : prevTimeMs;

    return {
      lastMessageFromMe: false,
      awaitingReplySince: awaitingSince,
      lastDomUnread: unreadCount,
      lastMessageSig:
        storeAuthoritativeSameMinute || crossSourceSameMinute
          ? prevSig || nextSig
          : nextSig || prevSig,
      lastMessageTimeMs:
        exactTimeMs ||
        (storeAuthoritativeSameMinute && safePrevForReturn) ||
        awaitingSince ||
        safePrevForReturn ||
        parsedTimeMs ||
        0,
      lastMessageSource: storeAuthoritativeSameMinute ? prevSource : source,
    };
  }

  function schedulePersistDirectory(delayMs) {
    dirPersistDirty = true;
    const targetDelay = typeof delayMs === 'number' && delayMs >= 100 ? delayMs : 2200;
    if (dirPersistTimer) {
      if (targetDelay >= 1000) return;
      clearTimeout(dirPersistTimer);
      dirPersistTimer = null;
    }
    dirPersistTimer = setTimeout(() => {
      dirPersistTimer = null;
      if (isWhatsAppAudioBusy()) {
        dirPersistDirtyDuringAudio = true;
        return;
      }
      dirPersistDirtyDuringAudio = false;
      dirPersistDirty = false;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        lastSelfDirPersistTs = Date.now();
        chrome.storage.local.set({ contactDirectory: cachedContactDirectory });
      }
    }, targetDelay);
  }

  function saveContactDirectoryEntry(name, phone, metaPatch, deferPersist) {
    const key = buildContactKey(name, phone);
    if (!key) return '';
    const existing = cachedContactDirectory[key] || {};
    const nextEntry = {
      ...existing,
      key,
      name: (name || existing.name || phone || 'Contato').trim(),
      phone: (phone || existing.phone || '').trim(),
      updatedAt: new Date().toISOString(),
    };

    if (metaPatch && typeof metaPatch === 'object') {
      if (metaPatch.lastMessagePreview !== undefined && metaPatch.lastMessagePreview !== '') {
        nextEntry.lastMessagePreview = metaPatch.lastMessagePreview;
      }
      if (metaPatch.lastMessageTime !== undefined && metaPatch.lastMessageTime !== '') {
        nextEntry.lastMessageTime = metaPatch.lastMessageTime;
      }
      if (metaPatch.lastMessageFromMe !== undefined) {
        nextEntry.lastMessageFromMe = Boolean(metaPatch.lastMessageFromMe);
      }
      if (metaPatch.awaitingReplySince !== undefined) {
        nextEntry.awaitingReplySince = metaPatch.awaitingReplySince;
      }
      if (metaPatch.lastDomUnread !== undefined) {
        nextEntry.lastDomUnread = metaPatch.lastDomUnread;
      }
      if (metaPatch.lastMessageSig !== undefined && metaPatch.lastMessageSig !== '') {
        nextEntry.lastMessageSig = metaPatch.lastMessageSig;
      }
      if (metaPatch.lastMessageTimeMs !== undefined && metaPatch.lastMessageTimeMs > 0) {
        nextEntry.lastMessageTimeMs = metaPatch.lastMessageTimeMs;
      }
      if (metaPatch.lastMessageSource !== undefined && metaPatch.lastMessageSource !== '') {
        nextEntry.lastMessageSource = metaPatch.lastMessageSource;
      }
      if (metaPatch.avatarUrl && isValidAvatarUrl(metaPatch.avatarUrl)) {
        cacheAvatarUrl(nextEntry.name, nextEntry.phone, metaPatch.avatarUrl);
        if (
          metaPatch.avatarUrl.startsWith('https://') ||
          metaPatch.avatarUrl.startsWith('http://')
        ) {
          nextEntry.avatarUrl = metaPatch.avatarUrl;
        }
      }
    }

    const directionOrUnreadChanged =
      existing.lastMessageFromMe !== nextEntry.lastMessageFromMe ||
      existing.lastDomUnread !== nextEntry.lastDomUnread;

    const changed =
      existing.name !== nextEntry.name ||
      existing.phone !== nextEntry.phone ||
      existing.lastMessagePreview !== nextEntry.lastMessagePreview ||
      existing.lastMessageTime !== nextEntry.lastMessageTime ||
      directionOrUnreadChanged ||
      existing.awaitingReplySince !== nextEntry.awaitingReplySince ||
      existing.lastMessageSig !== nextEntry.lastMessageSig ||
      existing.lastMessageTimeMs !== nextEntry.lastMessageTimeMs ||
      existing.lastMessageSource !== nextEntry.lastMessageSource ||
      existing.avatarUrl !== nextEntry.avatarUrl;

    if (!changed && existing.key) return key;

    const nextDir = { ...cachedContactDirectory, [key]: nextEntry };
    const nameKey = normalizeText(nextEntry.name) ? 'n:' + normalizeText(nextEntry.name) : '';
    if (nameKey && nameKey !== key) {
      nextDir[nameKey] = nextEntry;
    }
    cachedContactDirectory = nextDir;
    invalidateUnifiedCache();
    if (deferPersist) {
      schedulePersistDirectory(directionOrUnreadChanged ? 450 : 2200);
    } else if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      if (isWhatsAppAudioBusy()) {
        dirPersistDirty = true;
        dirPersistDirtyDuringAudio = true;
      } else {
        dirPersistDirty = false;
        lastSelfDirPersistTs = Date.now();
        chrome.storage.local.set({ contactDirectory: nextDir });
      }
    }
    return key;
  }

  function findDirectoryEntryForContact(name, phone) {
    const direct = buildContactKey(name, phone);
    if (direct && cachedContactDirectory[direct]) return cachedContactDirectory[direct];
    const byName = normalizeText(name) ? 'n:' + normalizeText(name) : '';
    if (byName && cachedContactDirectory[byName]) return cachedContactDirectory[byName];
    for (const entry of Object.values(cachedContactDirectory || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        return entry;
      }
    }
    return null;
  }

  function registerAutoAttendanceForActiveChat(markReplied) {
    if (isActiveChatGroup()) return;
    const contact = extractActiveContact();
    if (!contact || (!contact.nome && !contact.telefone)) return;

    // Never auto-enroll contacts marked as ignored (Oficina, Perito, Colega, etc.)
    if (findIgnoredContactEntry(contact.nome, contact.telefone)) return;

    const key = buildContactKey(contact.nome, contact.telefone);
    if (!key) return;

    // If the operator starts typing/sending to a previously dismissed contact, restore them to active queue
    clearDismissedQueueForContact(contact.nome, contact.telefone);

    const now = Date.now();
    const nowTimeLabel = new Date(now).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const metaPatch = markReplied
      ? {
          lastMessageFromMe: true,
          awaitingReplySince: null,
          lastDomUnread: 0,
          lastMessageTime: nowTimeLabel,
          lastMessageTimeMs: now,
          lastMessageSource: 'send',
        }
      : null;

    if (markReplied) {
      clearMarkedRepliedForContact(contact.nome, contact.telefone);
      clearContactUnreadLocallyAndNotify(contact.nome, contact.telefone);
      saveContactDirectoryEntry(contact.nome, contact.telefone, metaPatch, false);
      lastCrmListSignature = '';
      lastFilterBarSignature = '';
    }

    if (!markReplied && key === lastAutoAttendKey && now - lastAutoAttendTs < 2500) return;
    lastAutoAttendKey = key;
    lastAutoAttendTs = now;

    if (!markReplied) {
      saveContactDirectoryEntry(contact.nome, contact.telefone, null, true);
    }

    // Deduplication: if this client already has an active claim, they are already in Em Atendimento
    const hasActiveClaim = cachedClaims.some((c) =>
      claimMatchesContact(c, contact.nome, contact.telefone)
    );
    if (hasActiveClaim) {
      if (markReplied) {
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      }
      return;
    }

    const existingAtt = findManualAttendanceForContact(contact.nome, contact.telefone);
    const nowIso = new Date().toISOString();

    if (existingAtt) {
      const updated = {
        ...cachedManualAttendance,
        [existingAtt.key]: {
          ...existingAtt,
          name: contact.nome || existingAtt.name,
          phone: contact.telefone || existingAtt.phone,
          lastActivityAt: nowIso,
        },
      };
      cachedManualAttendance = updated;
      chrome.storage.local.set({ manualAttendance: updated });
      if (markReplied) {
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      }
      return;
    }

    const displayName = contact.nome || contact.telefone;
    const newEntry = {
      key,
      name: displayName,
      phone: contact.telefone || '',
      startedAt: nowIso,
      lastActivityAt: nowIso,
    };

    const nextManual = { ...cachedManualAttendance, [key]: newEntry };
    cachedManualAttendance = nextManual;
    chrome.storage.local.set({ manualAttendance: nextManual }, () => {
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'SF_REFRESH_BADGE' });
      }
    });

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    showToast('"' + displayName + '" entrou em Em Atendimento.');
  }

  function finalizeAttendance(name, phone, explicitKey) {
    const keys = getManualAttendanceKeysForContact(name, phone);
    if (explicitKey && !keys.includes(explicitKey)) keys.push(explicitKey);

    const nextManual = { ...cachedManualAttendance };
    const nextUnread = { ...cachedUnreadMap };
    keys.forEach((k) => {
      delete nextManual[k];
      delete nextUnread[k];
    });
    cachedManualAttendance = nextManual;
    cachedUnreadMap = nextUnread;

    clearWaitingClientForContact(name, phone);
    clearMarkedRepliedForContact(name, phone);
    saveContactDirectoryEntry(
      name,
      phone,
      { awaitingReplySince: null, lastDomUnread: 0 },
      false
    );

    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'SF_FINALIZE_ATTENDANCE', keys });
    } else {
      chrome.storage.local.set({ manualAttendance: nextManual, unreadMap: nextUnread });
    }

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    if (document.getElementById(KANBAN_ID)) {
      openKanbanOverlay();
    }
    showToast('"' + (name || phone || 'Contato') + '" voltou para Novo e saiu da fila.');
  }

  function clickMatchingChatRow(queryText) {
    const paneSide = document.getElementById('pane-side');
    if (!paneSide) return false;
    const items = getChatListRows(paneSide);
    const normQ = normalizeText(queryText);

    const triggerRowClick = (row) => {
      const clickTarget =
        row.querySelector('[role="gridcell"]') ||
        row.querySelector('[data-testid="cell-frame-container"]') ||
        row;
      clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      clickTarget.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      clickTarget.click();
    };

    // 1. Exact/strong match first
    for (const { row } of items) {
      const title = extractRowTitle(row);
      if (title && contactMatchesTarget(title, title, queryText, queryText)) {
        triggerRowClick(row);
        return true;
      }
    }

    // 2. Fallback to first search result containing the query string
    if (normQ.length >= 2) {
      for (const { row } of items) {
        const title = extractRowTitle(row);
        if (title && normalizeText(title).includes(normQ)) {
          triggerRowClick(row);
          return true;
        }
      }
    }
    return false;
  }

  function clearWhatsAppNativeSearch() {
    const clearBtn =
      document.querySelector('#side button[aria-label*="Cancelar pesquisa" i]') ||
      document.querySelector('#side button[aria-label*="Cancel search" i]') ||
      document.querySelector('#side button[aria-label*="Limpar" i]') ||
      document.querySelector('#side [data-icon="x-alt"]')?.closest('button') ||
      document.querySelector('#side [data-icon="back"]')?.closest('button');
    if (clearBtn) {
      clearBtn.click();
    }
  }

  function formatPhoneForWaStore(rawPhone) {
    const raw = String(rawPhone || '').trim();
    const digits = raw.replace(/\\D/g, '');
    if (digits.length < 10 || digits.length > 15) return '';
    if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
      return digits;
    }
    if (!raw.startsWith('+') && (digits.length === 10 || digits.length === 11)) {
      return '55' + digits;
    }
    return digits;
  }

  function resolveKnownPhoneForNavigation(queryText, phoneHint) {
    const fromHint = formatPhoneForWaStore(phoneHint);
    if (fromHint) return fromHint;
    const fromQuery = formatPhoneForWaStore(queryText);
    if (fromQuery) return fromQuery;

    if (cachedContactDirectory && typeof cachedContactDirectory === 'object') {
      for (const entry of Object.values(cachedContactDirectory)) {
        if (!entry || !entry.phone) continue;
        if (contactMatchesTarget(entry.name || '', entry.phone, queryText, phoneHint || '')) {
          const wa = formatPhoneForWaStore(entry.phone);
          if (wa) return wa;
        }
      }
    }

    for (const c of cachedClaims || []) {
      if (!c) continue;
      if (
        contactMatchesTarget(
          c.clientName || '',
          c.normalizedPhone || c.clientPhone || '',
          queryText,
          phoneHint || ''
        )
      ) {
        const wa = formatPhoneForWaStore(c.normalizedPhone || c.clientPhone);
        if (wa) return wa;
      }
    }

    if (cachedManualAttendance && typeof cachedManualAttendance === 'object') {
      for (const att of Object.values(cachedManualAttendance)) {
        if (!att || !att.phone) continue;
        if (contactMatchesTarget(att.name || '', att.phone, queryText, phoneHint || '')) {
          const wa = formatPhoneForWaStore(att.phone);
          if (wa) return wa;
        }
      }
    }

    return '';
  }

  function fallbackOpenChatInDom(clean, keepFilterActive) {
    // 1. Try clicking directly if already mounted inside #pane-side
    if (clickMatchingChatRow(clean)) {
      setTimeout(() => {
        lastHeaderSignature = '';
        lastCrmListSignature = '';
        renderHeaderCluster();
        applyChatListFilteringAndRowBadges();
      }, 140);
      return;
    }

    // 2. Fallback to WhatsApp's native search input & auto-open chat
    const searchBox =
      document.querySelector('#side div[contenteditable="true"][role="textbox"]') ||
      document.querySelector('#side [contenteditable="true"]') ||
      document.querySelector('div[aria-label*="Pesquisar" i][contenteditable="true"]');

    if (searchBox) {
      const savedFilter = activeFilter;
      if (!keepFilterActive && activeFilter !== 'all') {
        setActiveFilter('all');
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      }

      searchBox.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(searchBox);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('delete', false);

        const dt = new DataTransfer();
        dt.setData('text/plain', clean);
        const searchPasteEvt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        const searchNotCancelled = searchBox.dispatchEvent(searchPasteEvt);
        if (searchNotCancelled && (!searchBox.textContent || !searchBox.textContent.trim())) {
          document.execCommand('insertText', false, clean);
        }

        const finishOpen = () => {
          setTimeout(() => {
            clearWhatsAppNativeSearch();
            if (keepFilterActive && savedFilter !== 'all') {
              activeFilter = savedFilter;
            }
            lastHeaderSignature = '';
            lastCrmListSignature = '';
            renderHeaderCluster();
            applyChatListFilteringAndRowBadges();
          }, 220);
        };

        setTimeout(() => {
          if (clickMatchingChatRow(clean)) {
            finishOpen();
          } else {
            setTimeout(() => {
              if (clickMatchingChatRow(clean)) {
                finishOpen();
              } else {
                showToast('Selecione "' + clean + '" na busca do WhatsApp.');
              }
            }, 420);
          }
        }, 360);
      } catch {
        showToast('Digite "' + clean + '" na busca do WhatsApp.');
      }
    } else {
      showToast('Use a busca do WhatsApp para abrir "' + clean + '".');
    }
  }

  async function searchAndOpenInWhatsApp(queryText, keepFilterActive, phoneHint, jidHint) {
    const clean = String(queryText || '').trim();
    const resolvedPhone = resolveKnownPhoneForNavigation(clean, phoneHint);
    if (!clean && !resolvedPhone && !jidHint) return;

    // 1. Primary path: Direct access to WhatsApp Web internal Store/Cmd via window.postMessage
    // Opens any conversation instantly (even scrolled off-screen or hidden by CRM filter) with zero reload!
    try {
      const res = await requestWaStore(
        'OPEN_CHAT',
        {
          name: clean,
          phone: resolvedPhone,
          jid: jidHint || '',
        },
        2200
      );
      if (res && res.ok) {
        if (res.chat && res.chat.phone) {
          const dispPhone = formatPhoneDisplay(res.chat.phone) || res.chat.phone;
          const contactName = res.chat.name || clean;
          if (contactName && dispPhone) {
            saveContactDirectoryEntry(contactName, dispPhone);
          }
        }
        setTimeout(() => {
          lastHeaderSignature = '';
          lastCrmListSignature = '';
          renderHeaderCluster();
          applyChatListFilteringAndRowBadges();
        }, 120);
        return;
      }
    } catch {
      // Fall through to DOM fallback
    }

    // 2. Fallback: Direct #pane-side click or native search box
    fallbackOpenChatInDom(clean || resolvedPhone, keepFilterActive);
  }

  function openUrlInSinistroFlow(targetUrl) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'SF_OPEN_SINISTROFLOW_URL', url: targetUrl }, (resp) => {
        if (!resp || !resp.ok) {
          window.open(targetUrl, '_blank', 'noopener');
        }
      });
    } else {
      window.open(targetUrl, '_blank', 'noopener');
    }
  }

  function captureRecentIncomingChatMessages(targetAlias, targetPhone) {
    try {
      const mainEl = document.querySelector('#main');
      if (!mainEl) return [];

      // Only capture messages from #main if the currently open chat matches the target contact
      // (or if no specific target was passed).
      const activeHeader = getActiveChatContact ? getActiveChatContact() : null;
      if (activeHeader && (targetAlias || targetPhone)) {
        const sameChat = contactMatchesTarget(
          activeHeader.nome || '',
          activeHeader.telefone || '',
          targetAlias || '',
          targetPhone || ''
        );
        if (!sameChat) return [];
      }

      const incomingNodes = mainEl.querySelectorAll('.message-in');
      const sourceNodes =
        incomingNodes.length > 0
          ? Array.from(incomingNodes).slice(-18)
          : Array.from(mainEl.querySelectorAll('[data-pre-plain-text]')).slice(-18);

      const collected = [];
      for (const node of sourceNodes) {
        const textEls = node.querySelectorAll(
          'span.selectable-text.copyable-text, span._ao3e.selectable-text, div.copyable-text span[dir="ltr"], div.copyable-text span[dir="auto"]'
        );
        const parts = [];
        textEls.forEach((el) => {
          const txt = (el.textContent || '').trim();
          if (txt && !parts.includes(txt)) parts.push(txt);
        });
        const merged = parts.join(' ').replace(/\s+/g, ' ').trim();
        if (merged && merged.length >= 2 && merged.length <= 500) {
          collected.push(merged);
        }
      }
      return collected.slice(-15);
    } catch {
      return [];
    }
  }

  function launchOpenClaim(nome, telefone) {
    const base = cleanOrigin(cachedOrigin);
    const cleanAlias = (nome || '').trim();
    const cleanPhone = (telefone || '').trim();
    const recentMessages = captureRecentIncomingChatMessages(cleanAlias, cleanPhone);

    const openWithParams = (draftId) => {
      const params = new URLSearchParams({
        apelido: cleanAlias,
        nome: cleanAlias,
        telefone: cleanPhone,
        origem: 'whatsapp',
      });
      if (draftId) {
        params.set('draftId', draftId);
      } else if (recentMessages.length > 0) {
        const compactSummary = recentMessages.join(' | ').slice(0, 420);
        params.set('resumo', compactSummary);
      }
      const url = base + '/abrir-sinistro?' + params.toString();
      openUrlInSinistroFlow(url);
    };

    showToast(
      'Abrindo Comunicado no Flow' +
        (cleanAlias || cleanPhone
          ? ' (' + [cleanAlias, cleanPhone].filter(Boolean).join(' · ') + ')'
          : '') +
        (recentMessages.length > 0 ? ' · ' + recentMessages.length + ' msg(s) lida(s)' : '') +
        '...'
    );

    if (recentMessages.length === 0) {
      openWithParams(null);
      return;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 1800) : null;

    fetch(base + '/api/extension/intake-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        alias: cleanAlias,
        phone: cleanPhone,
        messages: recentMessages,
        capturedAt: new Date().toISOString(),
      }),
      signal: controller ? controller.signal : undefined,
    })
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data) => {
        if (timer) clearTimeout(timer);
        openWithParams(data && data.ok && data.draftId ? String(data.draftId) : null);
      })
      .catch(() => {
        if (timer) clearTimeout(timer);
        openWithParams(null);
      });
  }

  function openClaimInSinistroFlow(protocol) {
    const base = cleanOrigin(cachedOrigin);
    openUrlInSinistroFlow(base + '/?protocolo=' + encodeURIComponent(protocol));
  }

  function sendClaimEvent(payload, successMsg) {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    chrome.runtime.sendMessage(
      {
        type: 'SF_SUBMIT_CLAIM_EVENT',
        eventType: payload.type,
        protocol: payload.protocol,
        stage: payload.stage,
        note: payload.note,
      },
      (resp) => {
        if (resp && resp.ok) {
          if (resp.queuedOffline) {
            showToast('Salvo na fila offline — será sincronizado automaticamente.');
          } else {
            showToast(successMsg || 'Sincronizado com o SinistroFlow.');
          }
        }
      }
    );
  }

  function insertTextIntoWhatsAppComposer(text) {
    const composer =
      document.querySelector('#main footer div[contenteditable="true"][data-tab]') ||
      document.querySelector('#main footer div[contenteditable="true"][role="textbox"]') ||
      document.querySelector('#main footer [contenteditable="true"]');

    if (composer) {
      composer.focus();
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const pasteEvt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        const notCancelled = composer.dispatchEvent(pasteEvt);

        if (notCancelled && (!composer.textContent || !composer.textContent.trim())) {
          document.execCommand('insertText', false, text);
        }
        registerAutoAttendanceForActiveChat();
        showToast('Mensagem inserida no campo do WhatsApp. Revise e aperte Enter.');
        return;
      } catch {
        // Fall through to clipboard
      }
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast('Mensagem copiada! Clique no campo do WhatsApp e aperte Ctrl+V.'))
        .catch(() => showToast('Não foi possível inserir automaticamente.'));
    }
  }

  function buildQuickMessageTemplates(contact, primaryClaim) {
    const firstName =
      (contact && contact.nome ? contact.nome : primaryClaim ? primaryClaim.clientName : '')
        .trim()
        .split(/\\s+/)[0] || 'cliente';

    const pendingDocs =
      primaryClaim && Array.isArray(primaryClaim.pendingDocs) ? primaryClaim.pendingDocs : [];

    const docsMsg =
      pendingDocs.length > 0
        ? 'Olá ' +
          firstName +
          ', tudo bem? Para darmos sequência ao seu sinistro ' +
          primaryClaim.badgeLabel +
          ' (Protocolo ' +
          primaryClaim.protocol +
          '), ainda precisamos dos seguintes documentos:\\n\\n' +
          pendingDocs.map((d, i) => i + 1 + '. ' + d).join('\\n') +
          '\\n\\nAssim que puder enviar por aqui, já anexamos na seguradora!'
        : 'Olá ' +
          firstName +
          ', tudo bem? Para agilizar a análise do seu sinistro, poderia nos enviar as fotos e os documentos pendentes por aqui? Assim que recebermos, já encaminhamos à seguradora.';

    const bankMsg =
      'Olá ' +
      firstName +
      '! Para preenchermos a Autorização de Pagamento da indenização junto à seguradora, por favor nos informe os dados bancários do titular da apólice:\\n\\n' +
      '• Banco (nome e código):\\n' +
      '• Tipo de conta (Corrente ou Poupança):\\n' +
      '• Agência (com dígito):\\n' +
      '• Conta (com dígito):\\n' +
      '• CPF do titular:';

    const statusMsg = primaryClaim
      ? 'Olá ' +
        firstName +
        ', passando para atualizar seu sinistro ' +
        primaryClaim.badgeLabel +
        ' (Protocolo ' +
        primaryClaim.protocol +
        '):\\n• Etapa atual: ' +
        primaryClaim.stage +
        '\\n• Prazo de acompanhamento: ' +
        primaryClaim.slaLabel +
        '\\n\\nQualquer dúvida estou à disposição!'
      : 'Olá ' +
        firstName +
        ', estou acompanhando o seu atendimento de sinistro e assim que tivermos retorno da seguradora aviso por aqui!';

    const receivedMsg = primaryClaim
      ? 'Olá ' +
        firstName +
        '! Confirmamos o recebimento dos documentos referentes ao protocolo ' +
        primaryClaim.protocol +
        ' (' +
        primaryClaim.badgeLabel +
        '). Já estamos encaminhando à seguradora e acompanhando o prazo de retorno.'
      : 'Olá ' +
        firstName +
        '! Confirmamos o recebimento dos documentos. Já estamos dando andamento junto à seguradora.';

    return [
      {
        title:
          pendingDocs.length > 0
            ? 'Cobrar documentos pendentes (' + pendingDocs.length + ' itens)'
            : 'Solicitar documentos do sinistro',
        desc:
          pendingDocs.length > 0
            ? 'Monta automaticamente a lista exata de itens faltantes no checklist.'
            : 'Mensagem padrão solicitando fotos e comprovantes.',
        text: docsMsg,
      },
      {
        title: 'Solicitar dados bancários para indenização',
        desc: 'Pede banco, tipo de conta, agência, conta com dígito e CPF do titular.',
        text: bankMsg,
      },
      {
        title: 'Atualizar andamento e protocolo',
        desc: primaryClaim
          ? 'Informa protocolo ' + primaryClaim.protocol + ' e etapa "' + primaryClaim.stage + '".'
          : 'Mensagem de acompanhamento de atendimento.',
        text: statusMsg,
      },
      {
        title: 'Confirmar recebimento de documentos',
        desc: 'Avisa o cliente que os arquivos foram recebidos e serão enviados à seguradora.',
        text: receivedMsg,
      },
    ];
  }

  function openQuickMessagesModal(contact, primaryClaim) {
    const existing = document.getElementById('sf-quick-msg-modal');
    if (existing) existing.remove();

    const templates = buildQuickMessageTemplates(contact, primaryClaim);
    const backdrop = document.createElement('div');
    backdrop.id = 'sf-quick-msg-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Mensagens Rápidas — Mini CRM</h3>
        <p class="sf-modal-subtitle">Clique em um modelo para preencher o campo de mensagem do WhatsApp.</p>
        <div class="sf-template-list" id="sf-template-list"></div>
        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-qm-close">Fechar</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);
    const listEl = document.getElementById('sf-template-list');
    templates.forEach((tpl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sf-template-btn';
      btn.innerHTML =
        '<span class="sf-template-title">' +
        escapeHtml(tpl.title) +
        '</span><span class="sf-template-desc">' +
        escapeHtml(tpl.desc) +
        '</span>';
      btn.addEventListener('click', () => {
        backdrop.remove();
        insertTextIntoWhatsAppComposer(tpl.text);
      });
      listEl.appendChild(btn);
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-qm-close').addEventListener('click', () => backdrop.remove());
  }

  function openContactLabelsModal(contact, primaryClaim) {
    const existing = document.getElementById('sf-contact-labels-modal');
    if (existing) existing.remove();

    const contactName =
      (contact && contact.nome) || (primaryClaim && primaryClaim.clientName) || 'Contato';
    const contactPhone =
      (contact && contact.telefone) || (primaryClaim && primaryClaim.clientPhone) || '';
    const contactKey = buildContactKey(contactName, contactPhone);

    if (!contactKey) {
      showToast('Abra uma conversa no WhatsApp Web primeiro.');
      return;
    }

    saveContactDirectoryEntry(contactName, contactPhone);

    const assignedSet = new Set(
      getLabelsForContact(contactName, contactPhone, primaryClaim).map((l) => l.id)
    );

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-contact-labels-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Etiquetas da Conversa</h3>
        <p class="sf-modal-subtitle">\${escapeHtml(contactName)} — selecione as etiquetas para organizar e filtrar esta conversa.</p>
        <div id="sf-contact-labels-list"></div>
        <div class="sf-actions" style="justify-content:space-between;">
          <button type="button" class="sf-btn-cancel" id="sf-open-lbl-mgr">+ Gerenciar Etiquetas</button>
          <button type="button" class="sf-btn-confirm" id="sf-cl-done">Concluir</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const renderList = () => {
      const container = document.getElementById('sf-contact-labels-list');
      if (!container) return;
      if (cachedLabels.length === 0) {
        container.innerHTML =
          '<p style="font-size:12px;color:#64748b;">Nenhuma etiqueta criada ainda.</p>';
        return;
      }
      container.innerHTML = '';
      cachedLabels.forEach((lbl) => {
        const checked = assignedSet.has(lbl.id);
        const row = document.createElement('label');
        row.className = 'sf-label-check-row';
        row.innerHTML =
          '<span style="display:flex;align-items:center;gap:8px;"><span class="sf-label-dot" style="background:' +
          escapeHtml(lbl.color) +
          ';width:10px;height:10px;"></span><span>' +
          escapeHtml(lbl.name) +
          '</span></span>' +
          '<input type="checkbox" ' +
          (checked ? 'checked' : '') +
          ' />';

        row.querySelector('input').addEventListener('change', (e) => {
          if (e.target.checked) assignedSet.add(lbl.id);
          else assignedSet.delete(lbl.id);

          const nextMap = { ...cachedContactLabels };
          const ids = Array.from(assignedSet);
          if (ids.length > 0) nextMap[contactKey] = ids;
          else delete nextMap[contactKey];

          const nameKey = normalizeText(contactName) ? 'n:' + normalizeText(contactName) : '';
          if (nameKey && nameKey !== contactKey) {
            if (ids.length > 0) nextMap[nameKey] = ids;
            else delete nextMap[nameKey];
          }

          cachedContactLabels = nextMap;
          chrome.storage.local.set({ contactLabels: nextMap });
          lastHeaderSignature = '';
          lastFilterBarSignature = '';
          lastCrmListSignature = '';
          renderFilterBar();
          applyChatListFilteringAndRowBadges();
          renderHeaderCluster();
        });
        container.appendChild(row);
      });
    };

    renderList();

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-cl-done').addEventListener('click', () => backdrop.remove());
    document.getElementById('sf-open-lbl-mgr').addEventListener('click', () => {
      backdrop.remove();
      openLabelManagerModal();
    });
  }

  function openLabelManagerModal() {
    const existing = document.getElementById('sf-label-manager-modal');
    if (existing) existing.remove();

    let selectedColor = LABEL_COLORS[0];

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-label-manager-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Etiquetas Personalizadas</h3>
        <p class="sf-modal-subtitle">Crie etiquetas próprias para aparecerem na barra de filtros do WhatsApp Web.</p>

        <div class="sf-field">
          <label for="sf-new-label-name">Nome da nova etiqueta</label>
          <input id="sf-new-label-name" type="text" placeholder="Ex.: Aguardando Vistoria, VIP, Retorno..." maxlength="26" />
        </div>

        <div class="sf-field">
          <label>Cor da etiqueta</label>
          <div class="sf-swatch-row" id="sf-swatch-row"></div>
        </div>

        <button type="button" class="sf-btn-confirm" id="sf-create-label-btn" style="width:100%;margin-bottom:14px;">Criar Etiqueta</button>

        <div class="sf-field" style="margin-bottom:0;">
          <label>Etiquetas existentes</label>
          <div id="sf-existing-labels-list"></div>
        </div>

        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-lm-close">Fechar</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const swatchRow = document.getElementById('sf-swatch-row');
    LABEL_COLORS.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sf-swatch' + (hex === selectedColor ? ' is-selected' : '');
      btn.style.background = hex;
      btn.addEventListener('click', () => {
        selectedColor = hex;
        swatchRow.querySelectorAll('.sf-swatch').forEach((s) => s.classList.remove('is-selected'));
        btn.classList.add('is-selected');
      });
      swatchRow.appendChild(btn);
    });

    const renderExisting = () => {
      const box = document.getElementById('sf-existing-labels-list');
      if (!box) return;
      if (cachedLabels.length === 0) {
        box.innerHTML = '<p style="font-size:11px;color:#64748b;">Nenhuma etiqueta cadastrada.</p>';
        return;
      }
      box.innerHTML = '';
      cachedLabels.forEach((lbl) => {
        const row = document.createElement('div');
        row.className = 'sf-label-check-row';
        row.style.cursor = 'default';
        row.innerHTML =
          '<span style="display:flex;align-items:center;gap:8px;"><span class="sf-label-dot" style="background:' +
          escapeHtml(lbl.color) +
          ';width:10px;height:10px;"></span><span>' +
          escapeHtml(lbl.name) +
          '</span></span>' +
          '<button type="button" class="sf-link-btn" style="color:#dc2626;">Excluir</button>';
        row.querySelector('button').addEventListener('click', () => {
          const nextLabels = cachedLabels.filter((x) => x.id !== lbl.id);
          const nextMap = {};
          for (const [k, arr] of Object.entries(cachedContactLabels)) {
            const filtered = (Array.isArray(arr) ? arr : []).filter((id) => id !== lbl.id);
            if (filtered.length > 0) nextMap[k] = filtered;
          }
          if (activeFilter === 'label:' + lbl.id) activeFilter = 'all';
          cachedLabels = nextLabels;
          cachedContactLabels = nextMap;
          chrome.storage.local.set({ customLabels: nextLabels, contactLabels: nextMap });
          renderExisting();
          renderFilterBar();
          applyChatListFilteringAndRowBadges();
        });
        box.appendChild(row);
      });
    };

    renderExisting();

    document.getElementById('sf-create-label-btn').addEventListener('click', () => {
      const input = document.getElementById('sf-new-label-name');
      const name = (input.value || '').trim();
      if (!name) return;
      const newLabel = {
        id: 'lbl-' + Date.now(),
        name: name.slice(0, 26),
        color: selectedColor,
      };
      cachedLabels = [...cachedLabels, newLabel];
      chrome.storage.local.set({ customLabels: cachedLabels });
      input.value = '';
      renderExisting();
      renderFilterBar();
      showToast('Etiqueta "' + newLabel.name + '" criada.');
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-lm-close').addEventListener('click', () => backdrop.remove());
  }

  function openResponseTimeConfigModal() {
    const existing = document.getElementById('sf-rt-config-modal');
    if (existing) existing.remove();

    const current = normalizeRtThresholds(cachedRtThresholds);
    const currentSound = normalizeAttendanceSoundId(cachedAttendanceNotifSound);
    const currentVol = normalizeAttendanceSoundVol(cachedAttendanceNotifVolume);
    const soundOptionsHtml = ATTENDANCE_SOUND_OPTIONS.map(
      (opt) =>
        '<option value="' +
        escapeHtml(opt.id) +
        '"' +
        (opt.id === currentSound ? ' selected' : '') +
        '>' +
        escapeHtml(opt.label) +
        '</option>'
    ).join('');

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-rt-config-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML =
      '<div class="sf-modal-card">' +
      '<h3 class="sf-modal-title">Configurações do Atendimento</h3>' +
      '<p class="sf-modal-subtitle">Personalize as 4 faixas de tempo de resposta e o som exclusivo de notificação da aba Em Atendimento.</p>' +
      '<div class="sf-rt-grid">' +
      '<div class="sf-field"><label for="sf-rt-t1">Faixa 1 até (min)</label><input id="sf-rt-t1" type="number" min="1" max="10078" value="' +
      current.t1 +
      '" /></div>' +
      '<div class="sf-field"><label for="sf-rt-t2">Faixa 2 até (min)</label><input id="sf-rt-t2" type="number" min="2" max="10079" value="' +
      current.t2 +
      '" /></div>' +
      '<div class="sf-field"><label for="sf-rt-t3">Faixa 3 até (min)</label><input id="sf-rt-t3" type="number" min="3" max="10080" value="' +
      current.t3 +
      '" /></div>' +
      '</div>' +
      '<div class="sf-field" style="margin-bottom:10px;"><label>Prévia das 4 etiquetas na barra</label><div class="sf-rt-preview-row" id="sf-rt-preview-row"></div></div>' +
      '<div style="border-top:1px solid #e2e8f0;padding-top:10px;margin-top:6px;">' +
      '<div class="sf-field" style="margin-bottom:8px;"><label for="sf-cfg-sound">Som das notificações (Em Atendimento)</label>' +
      '<div style="display:flex;gap:6px;align-items:center;">' +
      '<select id="sf-cfg-sound" style="flex:1;padding:7px 9px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#ffffff;color:#0f172a;">' +
      soundOptionsHtml +
      '</select>' +
      '<button type="button" class="sf-crm-btn" id="sf-cfg-sound-play">▶ Ouvir</button>' +
      '</div></div>' +
      '<div class="sf-field" style="margin-bottom:6px;"><label for="sf-cfg-sound-vol">Volume do som (<span id="sf-cfg-sound-vol-val">' +
      currentVol +
      '%</span>)</label>' +
      '<input id="sf-cfg-sound-vol" type="range" min="20" max="100" step="5" value="' +
      currentVol +
      '" style="width:100%;accent-color:#1d4ed8;" />' +
      '</div></div>' +
      '<div class="sf-rt-error" id="sf-rt-error"></div>' +
      '<div class="sf-actions" style="justify-content:space-between;align-items:center;">' +
      '<button type="button" class="sf-link-btn" id="sf-rt-reset">Restaurar padrão</button>' +
      '<div style="display:flex;gap:8px;">' +
      '<button type="button" class="sf-btn-cancel" id="sf-rt-cancel">Cancelar</button>' +
      '<button type="button" class="sf-btn-confirm" id="sf-rt-save">Salvar</button>' +
      '</div>' +
      '</div>' +
      '</div>';

    document.body.appendChild(backdrop);

    const t1El = document.getElementById('sf-rt-t1');
    const t2El = document.getElementById('sf-rt-t2');
    const t3El = document.getElementById('sf-rt-t3');
    const soundEl = document.getElementById('sf-cfg-sound');
    const volEl = document.getElementById('sf-cfg-sound-vol');
    const volValEl = document.getElementById('sf-cfg-sound-vol-val');
    const playBtn = document.getElementById('sf-cfg-sound-play');
    const previewEl = document.getElementById('sf-rt-preview-row');
    const errorEl = document.getElementById('sf-rt-error');

    const readCandidate = () => ({
      t1: Math.round(Number(t1El.value)),
      t2: Math.round(Number(t2El.value)),
      t3: Math.round(Number(t3El.value)),
    });

    const validateCandidate = (cand) => {
      if (!Number.isFinite(cand.t1) || !Number.isFinite(cand.t2) || !Number.isFinite(cand.t3)) {
        return 'Informe números válidos em minutos nas 3 faixas.';
      }
      if (cand.t1 < 1) return 'O limite da Faixa 1 deve ser de pelo menos 1 minuto.';
      if (cand.t2 <= cand.t1) return 'A Faixa 2 deve ser maior que a Faixa 1.';
      if (cand.t3 <= cand.t2) return 'A Faixa 3 deve ser maior que a Faixa 2.';
      if (cand.t3 > 10080) return 'O limite máximo permitido é 10080 minutos (7 dias).';
      return '';
    };

    const updatePreview = () => {
      const cand = readCandidate();
      const err = validateCandidate(cand);
      errorEl.textContent = err;
      const bands = getResponseTimeBands(err ? current : cand);
      previewEl.innerHTML = bands
        .map(
          (b) =>
            '<span class="sf-rt-preview-chip"><span class="sf-label-dot" style="background:' +
            escapeHtml(b.color) +
            ';"></span><span>' +
            escapeHtml(b.label) +
            '</span></span>'
        )
        .join('');
    };

    updatePreview();
    [t1El, t2El, t3El].forEach((el) => el.addEventListener('input', updatePreview));

    if (volEl && volValEl) {
      volEl.addEventListener('input', () => {
        volValEl.textContent = volEl.value + '%';
      });
    }
    if (soundEl) {
      soundEl.addEventListener('change', () => {
        playAttendanceNotificationTone(soundEl.value, Number(volEl ? volEl.value : 80), true);
      });
    }
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        const chosen = soundEl ? soundEl.value : 'sinistro_duplo';
        if (chosen === 'silencioso') {
          showToast('Modo "Padrão do sistema" usa apenas o som do Windows/Chrome.');
          return;
        }
        playAttendanceNotificationTone(chosen, Number(volEl ? volEl.value : 80), true);
      });
    }

    document.getElementById('sf-rt-reset').addEventListener('click', () => {
      t1El.value = String(DEFAULT_RT_THRESHOLDS.t1);
      t2El.value = String(DEFAULT_RT_THRESHOLDS.t2);
      t3El.value = String(DEFAULT_RT_THRESHOLDS.t3);
      if (soundEl) soundEl.value = 'sinistro_duplo';
      if (volEl) volEl.value = '80';
      if (volValEl) volValEl.textContent = '80%';
      updatePreview();
    });

    document.getElementById('sf-rt-save').addEventListener('click', () => {
      const cand = readCandidate();
      const err = validateCandidate(cand);
      if (err) {
        errorEl.textContent = err;
        return;
      }
      cachedRtThresholds = normalizeRtThresholds(cand);
      cachedAttendanceNotifSound = normalizeAttendanceSoundId(soundEl ? soundEl.value : 'sinistro_duplo');
      cachedAttendanceNotifVolume = normalizeAttendanceSoundVol(volEl ? volEl.value : 80);
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          responseTimeThresholds: cachedRtThresholds,
          attendanceNotifSound: cachedAttendanceNotifSound,
          attendanceNotifVolume: cachedAttendanceNotifVolume,
        });
      }
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      backdrop.remove();
      showToast('Configurações de atendimento e som salvas.');
    });

    document.getElementById('sf-rt-cancel').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
  }

  function openNotesAndReminderModal(contact, primaryClaim) {
    const existing = document.getElementById('sf-notes-modal');
    if (existing) existing.remove();

    const clientName =
      (primaryClaim && primaryClaim.clientName) || (contact && contact.nome) || 'Cliente';
    const clientPhone =
      (primaryClaim && primaryClaim.clientPhone) || (contact && contact.telefone) || '';
    const contactKey = buildContactKey(clientName, clientPhone);

    const claimNotes =
      primaryClaim && Array.isArray(primaryClaim.recentNotes) ? primaryClaim.recentNotes : [];
    const localNotes = getLocalNotesForContact(clientName, clientPhone);
    const recentNotes = [...claimNotes, ...localNotes]
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, 12);
    const activeReminders = getRemindersForContact(clientName, clientPhone, primaryClaim);

    const defaultDue = new Date(Date.now() + 2 * 3600000);
    const toLocalInput = (d) => {
      const pad = (n) => String(n).padStart(2, '0');
      return (
        d.getFullYear() +
        '-' +
        pad(d.getMonth() + 1) +
        '-' +
        pad(d.getDate()) +
        'T' +
        pad(d.getHours()) +
        ':' +
        pad(d.getMinutes())
      );
    };

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-notes-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Nota Rápida &amp; Lembrete de Retorno</h3>
        <p class="sf-modal-subtitle">\${escapeHtml(clientName)}\${primaryClaim ? ' · ' + escapeHtml(primaryClaim.badgeLabel) + ' (' + escapeHtml(primaryClaim.protocol) + ')' : ''}</p>

        \${recentNotes.length > 0 ? '<div class="sf-notes-history">' + recentNotes.map((n) => '<div class="sf-note-item"><div class="sf-note-meta">' + escapeHtml(n.actor || 'Corretora') + ' · ' + new Date(n.timestamp).toLocaleString('pt-BR') + '</div><div>' + escapeHtml(n.text) + '</div></div>').join('') + '</div>' : ''}

        <div class="sf-field">
          <label for="sf-note-textarea">Nova anotação \${primaryClaim ? '(sincroniza no histórico do SinistroFlow)' : '(salva no Mini CRM)'}</label>
          <textarea id="sf-note-textarea" rows="3" placeholder="Ex.: Cliente informou que enviará fotos da vistoria até às 16h..."></textarea>
        </div>

        <div class="sf-field" style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:8px;">
            <input type="checkbox" id="sf-enable-reminder" style="width:auto;" />
            <span>Agendar lembrete de retorno com notificação no Chrome</span>
          </label>
          <div id="sf-reminder-fields" style="display:none;">
            <div class="sf-quick-preset-row">
              <button type="button" class="sf-preset-btn" data-mins="30">+30 min</button>
              <button type="button" class="sf-preset-btn" data-mins="120">+2 horas</button>
              <button type="button" class="sf-preset-btn" data-tomorrow="1">Amanhã 09:00</button>
            </div>
            <input id="sf-reminder-dt" type="datetime-local" value="\${toLocalInput(defaultDue)}" />
          </div>
        </div>

        \${activeReminders.length > 0 ? '<div class="sf-field"><label>Lembretes agendados</label><div id="sf-existing-rems"></div></div>' : ''}

        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-nr-cancel">Fechar</button>
          <button type="button" class="sf-btn-confirm" id="sf-nr-save">Salvar</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const enableCheck = document.getElementById('sf-enable-reminder');
    const remFields = document.getElementById('sf-reminder-fields');
    const dtInput = document.getElementById('sf-reminder-dt');

    enableCheck.addEventListener('change', () => {
      remFields.style.display = enableCheck.checked ? 'block' : 'none';
    });

    backdrop.querySelectorAll('.sf-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('data-tomorrow')) {
          const t = new Date();
          t.setDate(t.getDate() + 1);
          t.setHours(9, 0, 0, 0);
          dtInput.value = toLocalInput(t);
        } else {
          const mins = parseInt(btn.getAttribute('data-mins') || '30', 10);
          dtInput.value = toLocalInput(new Date(Date.now() + mins * 60000));
        }
      });
    });

    const remBox = document.getElementById('sf-existing-rems');
    if (remBox) {
      activeReminders.forEach((rem) => {
        const r = document.createElement('div');
        r.className = 'sf-label-check-row';
        r.style.cursor = 'default';
        r.innerHTML =
          '<span style="font-size:11px;font-weight:500;">' +
          new Date(rem.dueAtIso).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }) +
          ' — ' +
          escapeHtml(rem.note || 'Retorno agendado') +
          '</span>' +
          '<button type="button" class="sf-link-btn" style="color:#dc2626;">Concluir</button>';
        r.querySelector('button').addEventListener('click', () => {
          chrome.runtime.sendMessage({ type: 'SF_DELETE_REMINDER', id: rem.id }, () => {
            r.remove();
            showToast('Lembrete concluído.');
          });
        });
        remBox.appendChild(r);
      });
    }

    document.getElementById('sf-nr-save').addEventListener('click', () => {
      const noteText = (document.getElementById('sf-note-textarea').value || '').trim();
      const wantsRem = enableCheck.checked;

      if (!noteText && !wantsRem) {
        showToast('Escreva uma nota ou marque o lembrete de retorno.');
        return;
      }

      if (noteText && primaryClaim) {
        sendClaimEvent(
          { type: 'add_note', protocol: primaryClaim.protocol, note: noteText },
          'Nota salva e sincronizada com o SinistroFlow.'
        );
      } else if (noteText) {
        saveLocalNoteForContact(clientName, clientPhone, noteText);
        if (!wantsRem) {
          showToast('Nota salva no histórico do Mini CRM.');
        }
      }

      if (wantsRem) {
        const parsedDate = new Date(dtInput.value);
        const dueAtIso = Number.isNaN(parsedDate.getTime())
          ? new Date(Date.now() + 3600000).toISOString()
          : parsedDate.toISOString();
        chrome.runtime.sendMessage(
          {
            type: 'SF_ADD_REMINDER',
            contactKey,
            clientName,
            protocol: primaryClaim ? primaryClaim.protocol : '',
            badgeLabel: primaryClaim ? primaryClaim.badgeLabel : '',
            note: noteText || 'Retornar atendimento no WhatsApp',
            dueAtIso,
          },
          () => showToast('Lembrete agendado com notificação no Chrome.')
        );
      }

      backdrop.remove();
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-nr-cancel').addEventListener('click', () => backdrop.remove());
  }

  function openQuickSummaryModal(claim) {
    const existing = document.getElementById('sf-claim-summary-modal');
    if (existing) existing.remove();

    const pendingListHtml =
      Array.isArray(claim.pendingDocs) && claim.pendingDocs.length > 0
        ? '<ul class="sf-pending-list">' +
          claim.pendingDocs
            .slice(0, 5)
            .map((d) => '<li>' + escapeHtml(d) + '</li>')
            .join('') +
          (claim.pendingDocs.length > 5
            ? '<li>+' + (claim.pendingDocs.length - 5) + ' documento(s)...</li>'
            : '') +
          '</ul>'
        : '<p style="margin:4px 0 0;font-size:11px;color:#16a34a;font-weight:600;">Checklist completo.</p>';

    const stageOptionsHtml = CLAIM_STAGES.map(
      (st) =>
        '<option value="' +
        escapeHtml(st) +
        '"' +
        (st === claim.stage ? ' selected' : '') +
        '>' +
        escapeHtml(st) +
        '</option>'
    ).join('');

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-claim-summary-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">\${escapeHtml(claim.badgeLabel)}</h3>
        <p class="sf-modal-subtitle">Protocolo \${escapeHtml(claim.protocol)} · \${escapeHtml(claim.clientName)}</p>

        <div class="sf-summary-grid">
          <div>
            <span class="sf-summary-label">Prazo (SLA)</span>
            <span class="sf-summary-value">\${escapeHtml(claim.slaLabel)}\${claim.dueDateBR ? ' (' + escapeHtml(claim.dueDateBR) + ')' : ''}</span>
          </div>
          <div>
            <span class="sf-summary-label">Cobertura</span>
            <span class="sf-summary-value">\${escapeHtml(claim.coverage)}</span>
          </div>
          <div>
            <span class="sf-summary-label">Telefone</span>
            <span class="sf-summary-value">\${escapeHtml(claim.clientPhone || 'Não informado')}</span>
          </div>
          <div>
            <span class="sf-summary-label">Checklist</span>
            <span class="sf-summary-value">\${Number(claim.checklistDone || 0)}/\${Number(claim.checklistTotal || 0)} concluídos</span>
          </div>
        </div>

        <div class="sf-field">
          <label for="sf-summary-stage">Etapa do Sinistro (sincroniza com SinistroFlow)</label>
          <select id="sf-summary-stage">\${stageOptionsHtml}</select>
        </div>

        <div>
          <span class="sf-summary-label">Documentos pendentes</span>
          \${pendingListHtml}
        </div>

        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-summary-close">Fechar</button>
          <button type="button" class="sf-btn-cancel" id="sf-summary-note">Nota / Retorno</button>
          <button type="button" class="sf-btn-confirm" id="sf-summary-open-app">Abrir no SinistroFlow</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    document.getElementById('sf-summary-stage').addEventListener('change', (e) => {
      const nextStage = e.target.value;
      sendClaimEvent(
        { type: 'stage_change', protocol: claim.protocol, stage: nextStage },
        'Etapa atualizada para "' + nextStage + '".'
      );
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-summary-close').addEventListener('click', () => backdrop.remove());
    document.getElementById('sf-summary-note').addEventListener('click', () => {
      backdrop.remove();
      openNotesAndReminderModal(
        { nome: claim.clientName, telefone: claim.clientPhone },
        claim
      );
    });
    document.getElementById('sf-summary-open-app').addEventListener('click', () => {
      backdrop.remove();
      openClaimInSinistroFlow(claim.protocol);
    });
  }

  function openConfirmationPopup(initialName, initialPhone) {
    const existing = document.getElementById('sf-confirm-modal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-confirm-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Abrir Sinistro — SinistroFlow</h3>
        <p class="sf-modal-subtitle">Confirme os dados capturados do WhatsApp Web antes de prosseguir.</p>
        <div class="sf-field">
          <label for="sf-input-nome">Nome do Segurado</label>
          <input id="sf-input-nome" type="text" value="\${escapeHtml(initialName)}" placeholder="Nome completo" />
        </div>
        <div class="sf-field">
          <label for="sf-input-telefone">Telefone / WhatsApp</label>
          <input id="sf-input-telefone" type="text" value="\${escapeHtml(initialPhone)}" placeholder="(46) 99999-9999" />
        </div>
        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-cancel-btn">Cancelar</button>
          <button type="button" class="sf-btn-confirm" id="sf-confirm-btn">Abrir no Sistema</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);
    document.getElementById('sf-cancel-btn').addEventListener('click', () => backdrop.remove());
    document.getElementById('sf-confirm-btn').addEventListener('click', () => {
      const nome = document.getElementById('sf-input-nome').value.trim();
      const telefone = document.getElementById('sf-input-telefone').value.trim();
      backdrop.remove();
      launchOpenClaim(nome, telefone);
    });
  }

  function openKanbanOverlay() {
    const existing = document.getElementById(KANBAN_ID);
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = KANBAN_ID;
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-kanban-card-shell">
        <div class="sf-kanban-topbar">
          <div>
            <h3 class="sf-modal-title" style="margin:0;">Mini CRM Kanban — Sinistros em Atendimento</h3>
            <p class="sf-modal-subtitle" style="margin:2px 0 0;" id="sf-kanban-sub"></p>
          </div>
          <div class="sf-kanban-filters">
            <input id="sf-kanban-search" class="sf-kanban-input" type="text" placeholder="Buscar cliente, protocolo ou seguradora..." value="\${escapeHtml(kanbanSearch)}" />
            <select id="sf-kanban-label-select" class="sf-stage-select" style="max-width:170px;"></select>
            <button type="button" class="sf-filter-btn \${kanbanOnlyUnread ? 'is-active' : ''}" id="sf-kanban-unread-btn">Só não lidas</button>
            <button type="button" class="sf-filter-btn" id="sf-kanban-sync-btn">Atualizar</button>
            <button type="button" class="sf-btn-cancel" id="sf-kanban-close">Fechar</button>
          </div>
        </div>
        <div class="sf-kanban-board" id="sf-kanban-board"></div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const labelSelect = document.getElementById('sf-kanban-label-select');
    labelSelect.innerHTML =
      '<option value="">Todas as etiquetas</option>' +
      cachedLabels
        .map(
          (l) =>
            '<option value="' +
            escapeHtml(l.id) +
            '"' +
            (kanbanLabelFilter === l.id ? ' selected' : '') +
            '>' +
            escapeHtml(l.name) +
            '</option>'
        )
        .join('');

    const renderBoard = () => {
      const board = document.getElementById('sf-kanban-board');
      const sub = document.getElementById('sf-kanban-sub');
      if (!board) return;

      const q = normalizeText(kanbanSearch);
      const filtered = cachedClaims.filter((c) => {
        const unread = cachedUnreadMap[c.protocol];
        const isUnread = Boolean(unread && unread.unreadCount > 0);
        if (kanbanOnlyUnread && !isUnread) return false;
        if (kanbanLabelFilter) {
          const labels = getLabelsForContact(c.clientName, c.clientPhone, c);
          if (!labels.some((l) => l.id === kanbanLabelFilter)) return false;
        }
        if (!q) return true;
        return (
          normalizeText(c.clientName).includes(q) ||
          normalizeText(c.protocol).includes(q) ||
          normalizeText(c.badgeLabel).includes(q) ||
          normalizeText(c.clientPhone).includes(q)
        );
      });

      const manualEntries = Object.values(cachedManualAttendance || {}).filter((att) => {
        if (!att) return false;
        if (cachedClaims.some((c) => claimMatchesContact(c, att.name, att.phone))) return false;
        const unread = cachedUnreadMap[att.key];
        const isUnread = Boolean(unread && unread.unreadCount > 0);
        if (kanbanOnlyUnread && !isUnread) return false;
        if (kanbanLabelFilter) {
          const labels = getLabelsForContact(att.name, att.phone, null);
          if (!labels.some((l) => l.id === kanbanLabelFilter)) return false;
        }
        if (!q) return true;
        return (
          normalizeText(att.name).includes(q) ||
          normalizeText(att.phone).includes(q)
        );
      });

      const totalManual = Object.values(cachedManualAttendance || {}).filter(
        (att) => att && !cachedClaims.some((c) => claimMatchesContact(c, att.name, att.phone))
      ).length;

      if (sub) {
        sub.textContent =
          filtered.length +
          ' sinistro(s) + ' +
          manualEntries.length +
          ' triagem WhatsApp (' +
          (cachedClaims.length + totalManual) +
          ' total em atendimento)';
      }

      board.innerHTML = '';

      // Column 0: Triagem (WhatsApp) — contacts in manual Em Atendimento without formal claim yet
      const triageCol = document.createElement('div');
      triageCol.className = 'sf-kanban-col';
      triageCol.innerHTML =
        '<div class="sf-kanban-col-head"><span>Triagem (WhatsApp)</span><span class="sf-filter-count">' +
        manualEntries.length +
        '</span></div><div class="sf-kanban-col-body"></div>';
      const triageBody = triageCol.querySelector('.sf-kanban-col-body');
      if (manualEntries.length === 0) {
        triageBody.innerHTML =
          '<div style="padding:18px 8px;text-align:center;font-size:11px;color:#94a3b8;">Sem triagens pendentes</div>';
      } else {
        manualEntries.forEach((att) => {
          const unread = cachedUnreadMap[att.key];
          const isUnread = Boolean(unread && unread.unreadCount > 0);
          const labels = getLabelsForContact(att.name, att.phone, null);
          const rems = getRemindersForContact(att.name, att.phone, null);
          const localNotes = getLocalNotesForContact(att.name, att.phone);

          const card = document.createElement('div');
          card.className = 'sf-kcard' + (isUnread ? ' is-unread' : '');
          card.innerHTML = \`
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
              <div class="sf-kcard-name">\${escapeHtml(att.name || att.phone || 'Contato')}</div>
              \${isUnread ? '<span class="sf-filter-count is-alert">' + unread.unreadCount + ' nova(s)</span>' : ''}
            </div>
            <div class="sf-kcard-meta">
              <strong style="color:#065f46;">Em Atendimento (WhatsApp)</strong>\${att.phone ? ' · ' + escapeHtml(att.phone) : ''}
            </div>
            \${localNotes.length > 0 ? '<div class="sf-kcard-meta" style="color:#334155;">Nota: ' + escapeHtml(localNotes[0].text.slice(0, 70)) + '</div>' : ''}
            \${labels.length > 0 || rems.length > 0 ? '<div class="sf-row-badges" style="flex-wrap:wrap;">' + labels.map((l) => '<span class="sf-row-tag is-custom"><span class="sf-label-dot" style="background:' + escapeHtml(l.color) + ';"></span>' + escapeHtml(l.name) + '</span>').join('') + (rems.length > 0 ? '<span class="sf-row-tag is-reminder">Retorno ' + new Date(rems[0].dueAtIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>' : ''}
            <div class="sf-kcard-actions">
              <button type="button" class="sf-kcard-btn" data-action="chat">Chat</button>
              <button type="button" class="sf-kcard-btn" data-action="note">Nota</button>
              <button type="button" class="sf-kcard-btn is-primary" data-action="open-claim">Sinistro</button>
              <button type="button" class="sf-kcard-btn" style="color:#b91c1c;border-color:#fecaca;background:#fef2f2;" data-action="finish">Voltar p/ Novo</button>
            </div>
          \`;
          card.querySelector('[data-action="chat"]').addEventListener('click', () => {
            backdrop.remove();
            searchAndOpenInWhatsApp(att.name || att.phone, false, att.phone || '');
          });
          card.querySelector('[data-action="note"]').addEventListener('click', () => {
            openNotesAndReminderModal({ nome: att.name, telefone: att.phone }, null);
          });
          card.querySelector('[data-action="open-claim"]').addEventListener('click', () => {
            backdrop.remove();
            launchOpenClaim(att.name || '', att.phone || '');
          });
          card.querySelector('[data-action="finish"]').addEventListener('click', () => {
            finalizeAttendance(att.name, att.phone, att.key);
          });
          triageBody.appendChild(card);
        });
      }
      board.appendChild(triageCol);

      ACTIVE_KANBAN_STAGES.forEach((stageName) => {
        const colClaims = filtered.filter((c) => c.stage === stageName);
        const col = document.createElement('div');
        col.className = 'sf-kanban-col';
        col.innerHTML =
          '<div class="sf-kanban-col-head"><span>' +
          escapeHtml(stageName) +
          '</span><span class="sf-filter-count">' +
          colClaims.length +
          '</span></div><div class="sf-kanban-col-body"></div>';

        const body = col.querySelector('.sf-kanban-col-body');
        if (colClaims.length === 0) {
          body.innerHTML =
            '<div style="padding:18px 8px;text-align:center;font-size:11px;color:#94a3b8;">Sem sinistros</div>';
        } else {
          colClaims.forEach((claim) => {
            const unread = cachedUnreadMap[claim.protocol];
            const isUnread = Boolean(unread && unread.unreadCount > 0);
            const labels = getLabelsForContact(claim.clientName, claim.clientPhone, claim);
            const rems = getRemindersForContact(claim.clientName, claim.clientPhone, claim);

            const stageOpts = CLAIM_STAGES.map(
              (st) =>
                '<option value="' +
                escapeHtml(st) +
                '"' +
                (st === claim.stage ? ' selected' : '') +
                '>' +
                escapeHtml(st) +
                '</option>'
            ).join('');

            const card = document.createElement('div');
            card.className = 'sf-kcard' + (isUnread ? ' is-unread' : '');
            card.innerHTML = \`
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                <div class="sf-kcard-name">\${escapeHtml(claim.clientName)}</div>
                \${isUnread ? '<span class="sf-filter-count is-alert">' + unread.unreadCount + ' nova(s)</span>' : ''}
              </div>
              <div class="sf-kcard-meta">
                <strong style="color:#1e3a8a;">\${escapeHtml(claim.badgeLabel)}</strong> · <span style="font-family:monospace;">\${escapeHtml(claim.protocol)}</span>
              </div>
              <div class="sf-kcard-meta">
                \${escapeHtml(claim.slaLabel)} · \${Number(claim.checklistDone || 0)}/\${Number(claim.checklistTotal || 0)} docs
              </div>
              \${labels.length > 0 || rems.length > 0 ? '<div class="sf-row-badges" style="flex-wrap:wrap;">' + labels.map((l) => '<span class="sf-row-tag is-custom"><span class="sf-label-dot" style="background:' + escapeHtml(l.color) + ';"></span>' + escapeHtml(l.name) + '</span>').join('') + (rems.length > 0 ? '<span class="sf-row-tag is-reminder">Retorno ' + new Date(rems[0].dueAtIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</div>' : ''}
              <select class="sf-stage-select" style="width:100%;max-width:none;" data-action="stage">\${stageOpts}</select>
              <div class="sf-kcard-actions">
                <button type="button" class="sf-kcard-btn" data-action="chat">Chat</button>
                <button type="button" class="sf-kcard-btn" data-action="note">Nota</button>
                <button type="button" class="sf-kcard-btn is-primary" data-action="open">SinistroFlow</button>
              </div>
            \`;

            card.querySelector('[data-action="stage"]').addEventListener('change', (e) => {
              const nextStage = e.target.value;
              sendClaimEvent(
                { type: 'stage_change', protocol: claim.protocol, stage: nextStage },
                claim.protocol + ' movido para "' + nextStage + '".'
              );
            });
            card.querySelector('[data-action="chat"]').addEventListener('click', () => {
              backdrop.remove();
              searchAndOpenInWhatsApp(
                claim.clientName || claim.clientPhone,
                false,
                claim.normalizedPhone || claim.clientPhone || ''
              );
            });
            card.querySelector('[data-action="note"]').addEventListener('click', () => {
              openNotesAndReminderModal(
                { nome: claim.clientName, telefone: claim.clientPhone },
                claim
              );
            });
            card.querySelector('[data-action="open"]').addEventListener('click', () => {
              openClaimInSinistroFlow(claim.protocol);
            });

            body.appendChild(card);
          });
        }
        board.appendChild(col);
      });
    };

    backdrop.__sfRefreshBoard = renderBoard;
    renderBoard();

    document.getElementById('sf-kanban-search').addEventListener('input', (e) => {
      kanbanSearch = e.target.value || '';
      renderBoard();
    });
    labelSelect.addEventListener('change', (e) => {
      kanbanLabelFilter = e.target.value || '';
      renderBoard();
    });
    document.getElementById('sf-kanban-unread-btn').addEventListener('click', (e) => {
      kanbanOnlyUnread = !kanbanOnlyUnread;
      e.currentTarget.classList.toggle('is-active', kanbanOnlyUnread);
      renderBoard();
    });
    document.getElementById('sf-kanban-sync-btn').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' }, () => loadStateAndRender());
    });
    document.getElementById('sf-kanban-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
  }

  // Non-destructive Kanban refresh: preserves search input focus & scroll position
  function refreshOpenKanbanSafely() {
    const overlay = document.getElementById(KANBAN_ID);
    if (!overlay || typeof overlay.__sfRefreshBoard !== 'function') return;
    const activeEl = document.activeElement;
    if (
      activeEl &&
      overlay.contains(activeEl) &&
      (activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA')
    ) {
      return;
    }
    const board = document.getElementById('sf-kanban-board');
    const prevScrollLeft = board ? board.scrollLeft : 0;
    const prevColScrolls = board
      ? Array.from(board.querySelectorAll('.sf-kanban-col-body')).map((el) => el.scrollTop)
      : [];
    overlay.__sfRefreshBoard();
    if (board) {
      board.scrollLeft = prevScrollLeft;
      const nextCols = board.querySelectorAll('.sf-kanban-col-body');
      nextCols.forEach((el, idx) => {
        if (prevColScrolls[idx]) el.scrollTop = prevColScrolls[idx];
      });
    }
  }

  function getAvatarInitial(name) {
    const clean = String(name || '').trim();
    const match = clean.match(/[A-Za-zÀ-ÿ0-9]/);
    return match ? match[0].toUpperCase() : '?';
  }

  function formatDaysInAttendance(startedIso) {
    if (!startedIso) return '0d';
    const ms = new Date(startedIso).getTime();
    if (Number.isNaN(ms)) return '0d';
    const days = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
    return days + 'd';
  }

  function formatWaitingDuration(sinceMs) {
    if (!sinceMs || Number.isNaN(sinceMs)) return '';
    const diffMin = Math.max(1, Math.floor((Date.now() - sinceMs) / 60000));
    if (diffMin < 60) return diffMin + 'min';
    const hours = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    if (hours < 24) {
      return mins > 0 ? hours + 'h ' + mins + 'min' : hours + 'h';
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? days + 'd ' + remHours + 'h' : days + 'd';
  }

  function formatReminderDateTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // Build unified unique contact list for filter counts and the clean CRM list view
  function buildUnifiedTrackedContacts() {
    const list = [];

    const findExisting = (name, phone) =>
      list.find((item) => contactMatchesTarget(item.name, item.phone, name, phone));

    cachedClaims.forEach((claim) => {
      const preferredName = (claim.whatsappAlias || claim.clientName || '').trim();
      const preferredPhone = (claim.whatsappPhone || claim.clientPhone || '').trim();
      if (
        findIgnoredContactEntry(preferredName, preferredPhone) ||
        findIgnoredContactEntry(claim.clientName, claim.clientPhone) ||
        findDismissedQueueEntry(preferredName, preferredPhone) ||
        findDismissedQueueEntry(claim.clientName, claim.clientPhone)
      ) {
        return;
      }
      let entry =
        findExisting(preferredName, preferredPhone) ||
        findExisting(claim.clientName, claim.clientPhone);
      if (!entry) {
        entry = {
          name: preferredName || claim.clientName,
          insuredName: claim.clientName,
          phone: preferredPhone || claim.clientPhone || '',
          claims: [],
          manualAtt: null,
          labels: [],
          reminders: [],
          unreadCount: 0,
          liveUnreadUpdatedMs: 0,
          startedAt: claim.createdAt || claim.updatedAt || '',
          lastActivityAt: claim.updatedAt || claim.createdAt || '',
          lastMessagePreview: '',
          lastMessageTime: '',
          lastMessageTimeMs: 0,
          lastMessageFromMe: false,
          awaitingReplySince: null,
          waFeedIndex: 999999,
          domRowOrder: 999999,
          responseBucket: -1,
          avatarUrl: '',
        };
        list.push(entry);
      } else {
        if (!entry.insuredName && claim.clientName) entry.insuredName = claim.clientName;
        if (!entry.phone && preferredPhone) entry.phone = preferredPhone;
      }
      entry.claims.push(claim);
      const u = cachedUnreadMap[claim.protocol];
      if (u && u.unreadCount > 0) {
        entry.unreadCount = Math.max(entry.unreadCount, u.unreadCount);
        if (u.preview && !entry.lastMessagePreview) entry.lastMessagePreview = u.preview;
        if (u.updatedAt) {
          const ms = new Date(u.updatedAt).getTime();
          if (!Number.isNaN(ms)) {
            entry.liveUnreadUpdatedMs = Math.max(entry.liveUnreadUpdatedMs || 0, ms);
            if (!entry.awaitingReplySince) entry.awaitingReplySince = ms;
          }
        }
      }
    });

    Object.values(cachedManualAttendance || {}).forEach((att) => {
      if (!att || (isInvalidContactText(att.name) && !att.phone)) return;
      if (
        findIgnoredContactEntry(att.name, att.phone) ||
        findDismissedQueueEntry(att.name, att.phone)
      ) {
        return;
      }
      let entry = findExisting(att.name, att.phone);
      if (!entry) {
        entry = {
          name: att.name || att.phone || 'Contato',
          phone: att.phone || '',
          claims: [],
          manualAtt: att,
          labels: [],
          reminders: [],
          unreadCount: 0,
          liveUnreadUpdatedMs: 0,
          startedAt: att.startedAt || att.lastActivityAt || '',
          lastActivityAt: att.lastActivityAt || att.startedAt || '',
          lastMessagePreview: '',
          lastMessageTime: '',
          lastMessageTimeMs: 0,
          lastMessageFromMe: false,
          awaitingReplySince: null,
          waFeedIndex: 999999,
          domRowOrder: 999999,
          responseBucket: -1,
        };
        list.push(entry);
      } else {
        entry.manualAtt = att;
        if (att.startedAt && (!entry.startedAt || att.startedAt < entry.startedAt)) {
          entry.startedAt = att.startedAt;
        }
        if (att.lastActivityAt && att.lastActivityAt > entry.lastActivityAt) {
          entry.lastActivityAt = att.lastActivityAt;
        }
      }
      const u = cachedUnreadMap[att.key];
      if (u && u.unreadCount > 0) {
        entry.unreadCount = Math.max(entry.unreadCount, u.unreadCount);
        if (u.preview && !entry.lastMessagePreview) entry.lastMessagePreview = u.preview;
        if (u.updatedAt) {
          const ms = new Date(u.updatedAt).getTime();
          if (!Number.isNaN(ms)) {
            entry.liveUnreadUpdatedMs = Math.max(entry.liveUnreadUpdatedMs || 0, ms);
            if (!entry.awaitingReplySince) entry.awaitingReplySince = ms;
          }
        }
      }
    });

    // Include labeled contacts from contactDirectory or raw contactLabels keys
    for (const [k, labelIds] of Object.entries(cachedContactLabels || {})) {
      if (!Array.isArray(labelIds) || labelIds.length === 0) continue;
      const dir = cachedContactDirectory[k];
      const name = (dir && dir.name) || (k.startsWith('n:') ? k.slice(2) : k.slice(2));
      const phone = (dir && dir.phone) || (k.startsWith('p:') ? k.slice(2) : '');
      if ((!name && !phone) || (isInvalidContactText(name) && !phone)) continue;
      if (findIgnoredContactEntry(name, phone)) continue;
      let entry = findExisting(name, phone);
      if (!entry) {
        entry = {
          name: name || phone,
          phone,
          claims: [],
          manualAtt: null,
          labels: [],
          reminders: [],
          unreadCount: 0,
          startedAt: (dir && dir.updatedAt) || '',
          lastActivityAt: (dir && dir.updatedAt) || '',
          lastMessagePreview: '',
          lastMessageTime: '',
          lastMessageTimeMs: 0,
          lastMessageFromMe: false,
          awaitingReplySince: null,
          waFeedIndex: 999999,
          domRowOrder: 999999,
          responseBucket: -1,
        };
        list.push(entry);
      }
    }

    const nowMs = Date.now();
    const storeChats = Array.isArray(storeChatFeedCache) ? storeChatFeedCache : [];

    list.forEach((item) => {
      const primaryClaim = item.claims[0] || null;
      item.labels = getLabelsForContact(item.name, item.phone, primaryClaim);
      item.reminders = getRemindersForContact(item.name, item.phone, primaryClaim).sort(
        (a, b) => new Date(a.dueAtIso).getTime() - new Date(b.dueAtIso).getTime()
      );
      item.nextReminder = item.reminders[0] || null;
      item.hasDueReminder = Boolean(
        item.nextReminder && new Date(item.nextReminder.dueAtIso).getTime() <= nowMs
      );
      item.isWaitingClient = Boolean(findWaitingClientEntry(item.name, item.phone));
      item.isMarkedReplied = Boolean(findMarkedRepliedEntry(item.name, item.phone));

      const liveMapUnread = item.unreadCount;
      const liveUnreadUpdatedMs = Number(item.liveUnreadUpdatedMs || 0);

      const dir =
        findDirectoryEntryForContact(item.name, item.phone) ||
        (item.insuredName ? findDirectoryEntryForContact(item.insuredName, item.phone) : null);
      let dirTimeMs = 0;
      if (dir) {
        if (!item.phone && dir.phone) item.phone = dir.phone;
        if (dir.lastMessagePreview) item.lastMessagePreview = dir.lastMessagePreview;
        if (dir.lastMessageTime) item.lastMessageTime = dir.lastMessageTime;
        if (dir.lastMessageTimeMs && Number(dir.lastMessageTimeMs) > 0) {
          dirTimeMs = Number(dir.lastMessageTimeMs);
        }
        item.lastMessageFromMe = Boolean(dir.lastMessageFromMe);
        if (
          !item.lastMessageFromMe &&
          typeof dir.lastDomUnread === 'number' &&
          dir.lastDomUnread > item.unreadCount
        ) {
          item.unreadCount = dir.lastDomUnread;
        }
        if (item.lastMessageFromMe) {
          // Never let a stale reply entry erase a verified newer live unread notification
          const hasNewerLiveUnread =
            liveMapUnread > 0 &&
            !item.isMarkedReplied &&
            (!dirTimeMs || (liveUnreadUpdatedMs > 0 && liveUnreadUpdatedMs >= dirTimeMs - 1500));
          if (hasNewerLiveUnread) {
            item.lastMessageFromMe = false;
            item.unreadCount = Math.max(item.unreadCount, liveMapUnread);
            if (!item.awaitingReplySince) {
              item.awaitingReplySince = liveUnreadUpdatedMs || nowMs;
            }
          } else {
            item.awaitingReplySince = null;
            item.unreadCount = 0;
          }
        } else if (dir.awaitingReplySince) {
          item.awaitingReplySince = dir.awaitingReplySince;
        }
        if (!item.lastActivityAt && dir.updatedAt) item.lastActivityAt = dir.updatedAt;
      }

      // Cross-reference live WhatsApp Store chat feed for exact chronological message order & unread fallback
      let storeTimeMs = 0;
      for (let idx = 0; idx < storeChats.length; idx++) {
        const ch = storeChats[idx];
        if (!ch) continue;
        if (
          contactMatchesTarget(item.name, item.phone, ch.name || '', ch.phone || '') ||
          (item.insuredName &&
            contactMatchesTarget(item.insuredName, item.phone, ch.name || '', ch.phone || ''))
        ) {
          item.waFeedIndex = idx;
          if (ch.lastMsgTimeSec && Number(ch.lastMsgTimeSec) > 0) {
            storeTimeMs = Number(ch.lastMsgTimeSec) * 1000;
          }
          const storeUnread = Math.max(0, Number(ch.unreadCount || 0));
          if (storeUnread > 0 && !ch.lastMsgFromMe && !item.isMarkedReplied && storeTimeMs >= dirTimeMs) {
            item.lastMessageFromMe = false;
            item.unreadCount = Math.max(item.unreadCount, storeUnread);
            if (!item.awaitingReplySince && storeTimeMs > 0) {
              item.awaitingReplySince = storeTimeMs;
            }
          }
          break;
        }
      }

      // Live #pane-side vertical row position fallback (between Store polls)
      const normKey = normalizeText(item.name);
      if (normKey && domRowOrderMap.has(normKey)) {
        item.domRowOrder = domRowOrderMap.get(normKey);
      } else if (item.insuredName) {
        const insuredNorm = normalizeText(item.insuredName);
        if (insuredNorm && domRowOrderMap.has(insuredNorm)) {
          item.domRowOrder = domRowOrderMap.get(insuredNorm);
        }
      }

      // Also detect leaked outgoing signature / WDS tick text as replied by me
      const rawPrev = item.lastMessagePreview || '';
      const cleanPrev = sanitizePreviewText(rawPrev);
      if (
        !item.lastMessageFromMe &&
        item.unreadCount === 0 &&
        (/^wds-ic-(read|dblcheck|check|sent|delivered)/i.test(rawPrev) ||
          previewLooksLikeMySignature(cleanPrev))
      ) {
        item.lastMessageFromMe = true;
      }

      item.avatarUrl =
        lookupCachedAvatarUrl(item.name, item.phone, dir) ||
        (item.insuredName ? lookupCachedAvatarUrl(item.insuredName, item.phone, dir) : '');

      // Strict response-time rule:
      // - If broker sent the last message OR manually marked Respondido -> timer is strictly zeroed (null)
      // - If waiting on client with no unread -> paused
      // - Otherwise, if client sent the last message without reply -> count from latest client message
      const pastDayLabel = isPastDayTimeLabel(item.lastMessageTime);
      const pastDayEndMs = pastDayLabel ? getPastDayEndMs(item.lastMessageTime) : 0;
      const parsedClockMs = parseWhatsAppTimeToMs(item.lastMessageTime) || 0;

      if (item.lastMessageFromMe || item.isMarkedReplied) {
        item.awaitingReplySince = null;
        item.unreadCount = 0;
      } else if (item.isWaitingClient && item.unreadCount === 0) {
        item.awaitingReplySince = null;
      } else if (item.unreadCount > 0 && !item.awaitingReplySince) {
        item.awaitingReplySince = storeTimeMs || parsedClockMs || (pastDayLabel ? null : nowMs);
      }

      // Self-heal polluted awaitingReplySince (e.g., Date.now() previously stamped onto a past-day chat)
      if (item.awaitingReplySince) {
        if (storeTimeMs > 0 && item.awaitingReplySince > storeTimeMs + 120000) {
          item.awaitingReplySince = storeTimeMs;
        } else if (pastDayLabel && pastDayEndMs > 0 && item.awaitingReplySince > pastDayEndMs) {
          item.awaitingReplySince = storeTimeMs || parsedClockMs || null;
        }
      }

      // Authoritative chronological timestamp for 100% WhatsApp ordering (incoming OR outgoing).
      // Always trust WhatsApp Store real timestamp over a potentially polluted cached dirTimeMs,
      // except during the 20s window immediately after a local Send or a newer live unread arrival.
      const activityMs = item.lastActivityAt ? Date.parse(item.lastActivityAt) || 0 : 0;
      const hasRecentLocalSend = Boolean(
        dir && dir.lastMessageSource === 'send' && dirTimeMs > storeTimeMs && nowMs - dirTimeMs < 20000
      );
      const hasNewerLiveEvent = Boolean(
        liveMapUnread > 0 && !item.isMarkedReplied && liveUnreadUpdatedMs > storeTimeMs + 2000
      );
      if (storeTimeMs > 0 && !hasRecentLocalSend && !hasNewerLiveEvent) {
        item.lastMessageTimeMs = storeTimeMs;
      } else {
        const safeDirTimeMs =
          pastDayLabel && pastDayEndMs > 0 && dirTimeMs > pastDayEndMs ? 0 : dirTimeMs;
        item.lastMessageTimeMs =
          Math.max(safeDirTimeMs, storeTimeMs, Number(item.awaitingReplySince || 0)) ||
          parsedClockMs ||
          activityMs ||
          0;
      }

      // Classify into one of the 4 editable response-time bands (only active attendance awaiting broker reply)
      const isInAttendance = item.claims.length > 0 || Boolean(item.manualAtt);
      item.responseBucket =
        isInAttendance && item.awaitingReplySince
          ? computeResponseTimeBucket(item.awaitingReplySince, nowMs)
          : -1;
    });

    return list;
  }

  function scheduleHydrateMissingCrmAvatars(items) {
    if (isWhatsAppAudioBusy()) return;
    if (!Array.isArray(items) || items.length === 0) return;
    const now = Date.now();
    const missing = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it.avatarUrl) continue;
      const key = buildContactKey(it.name, it.phone);
      if (!key) continue;
      const lastTry = avatarLookupCooldown.get(key) || 0;
      if (now - lastTry < 60000) continue;
      avatarLookupCooldown.set(key, now);
      missing.push({ key, name: it.name, phone: it.phone || '' });
      if (missing.length >= 8) break;
    }
    if (missing.length === 0) return;
    if (avatarHydrateTimer) clearTimeout(avatarHydrateTimer);
    avatarHydrateTimer = setTimeout(() => {
      avatarHydrateTimer = null;
      if (isWhatsAppAudioBusy()) return;
      requestWaStore('GET_AVATARS', { items: missing }, 3500).then((res) => {
        if (isWhatsAppAudioBusy()) return;
        if (!res || !res.ok || !res.avatars) return;
        let updatedAny = false;
        for (let i = 0; i < missing.length; i++) {
          const req = missing[i];
          const found = res.avatars[req.key];
          if (!found) continue;
          const nextPhone = found.phone
            ? formatPhoneDisplay(found.phone) || found.phone
            : req.phone;
          if (found.avatarUrl && isValidAvatarUrl(found.avatarUrl)) {
            cacheAvatarUrl(req.name, nextPhone, found.avatarUrl);
            saveContactDirectoryEntry(req.name, nextPhone, { avatarUrl: found.avatarUrl }, true);
            updatedAny = true;
          } else if (nextPhone && !req.phone) {
            saveContactDirectoryEntry(req.name, nextPhone, undefined, true);
            updatedAny = true;
          }
        }
        if (updatedAny && !isWhatsAppAudioBusy()) {
          lastCrmListSignature = '';
          const paneSide = document.getElementById('pane-side');
          if (paneSide) renderCrmContactList(paneSide);
        }
      });
    }, 350);
  }

  function findWaitingClientEntry(name, phone) {
    for (const entry of Object.values(cachedWaitingClientMap || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        return entry;
      }
    }
    return null;
  }

  function clearWaitingClientForContact(name, phone) {
    const nextMap = { ...(cachedWaitingClientMap || {}) };
    let changed = false;
    for (const [k, entry] of Object.entries(nextMap)) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        delete nextMap[k];
        changed = true;
      }
    }
    if (changed) {
      cachedWaitingClientMap = nextMap;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ waitingClientMap: nextMap });
      }
      lastHeaderSignature = '';
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
    }
    return changed;
  }

  function toggleWaitingClientForActiveChat(contact, primaryClaim) {
    const name = (contact && contact.nome) || (primaryClaim && primaryClaim.clientName) || '';
    const phone = (contact && contact.telefone) || (primaryClaim && primaryClaim.clientPhone) || '';
    const key = buildContactKey(name, phone);
    if (!key) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    const existing = findWaitingClientEntry(name, phone);
    if (existing) {
      clearWaitingClientForContact(name, phone);
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      showToast('"' + (name || phone) + '" removido de Aguardando cliente.');
      return;
    }

    // Ensure contact stays in Em Atendimento when marked as Aguardando cliente
    const hasClaim = Boolean(primaryClaim);
    const hasManual = Boolean(findManualAttendanceForContact(name, phone));
    const nowIso = new Date().toISOString();
    if (!hasClaim && !hasManual && !isActiveChatGroup()) {
      const nextManual = {
        ...cachedManualAttendance,
        [key]: {
          key,
          name: name || phone,
          phone: phone || '',
          startedAt: nowIso,
          lastActivityAt: nowIso,
        },
      };
      cachedManualAttendance = nextManual;
      chrome.storage.local.set({ manualAttendance: nextManual });
    }

    saveContactDirectoryEntry(
      name,
      phone,
      { awaitingReplySince: null, lastMessageFromMe: true, lastDomUnread: 0 },
      false
    );
    clearMarkedRepliedForContact(name, phone);
    clearDismissedQueueForContact(name, phone);

    const nextWaiting = {
      ...(cachedWaitingClientMap || {}),
      [key]: {
        key,
        name: name || phone,
        phone: phone || '',
        markedAt: nowIso,
      },
    };
    cachedWaitingClientMap = nextWaiting;
    chrome.storage.local.set({ waitingClientMap: nextWaiting });

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    showToast('"' + (name || phone) + '" marcado como Aguardando cliente.');
  }

  function normalizeSnapshotText(val) {
    return String(val || '')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase()
      .slice(0, 60);
  }

  function isAudioOrGenericMediaPreview(text) {
    const s = String(text || '').trim().toLowerCase();
    if (!s) return true;
    if (/^\\d{1,2}:\\d{2}$/.test(s)) return true;
    if (/^(?:🎤|📷|🎥|📹|📄|📎|🖼|🎵|🎧)?\\s*(?:audio|áudio|mensagem de voz|voice message|foto|photo|imagem|image|video|vídeo|documento|document|figurinha|sticker|gif|contato|contact)/i.test(s)) {
      return true;
    }
    return false;
  }

  function captureLiveMessageSnapshotForContact(name, phone) {
    let rowPreview = '';
    let rowTime = '';
    let rowUnread = 0;

    const paneSide = document.getElementById('pane-side');
    if (paneSide) {
      const rowEntries = getChatListRows(paneSide);
      for (let i = 0; i < rowEntries.length; i++) {
        const rowTitle = extractRowTitle(rowEntries[i].row);
        if (rowTitle && contactMatchesTarget(rowTitle, rowTitle, name, phone)) {
          const meta = extractRowMetadata(rowEntries[i].row, rowTitle);
          rowPreview = normalizeSnapshotText(meta.preview);
          rowTime = normalizeSnapshotText(meta.timeText);
          rowUnread = Math.max(0, Number(meta.unreadCount || 0));
          break;
        }
      }
    }

    // Only read #main bubble metadata if the currently open chat actually matches this contact
    const activeDom = extractActiveContact();
    const isSameActive = Boolean(
      activeDom && contactMatchesTarget(activeDom.nome || '', activeDom.telefone || '', name, phone)
    );
    const mainMeta = isSameActive ? extractLatestMainMessageMeta() : null;
    const mainPreview = mainMeta ? normalizeSnapshotText(mainMeta.preview) : '';
    const mainTime = mainMeta ? normalizeSnapshotText(mainMeta.timeText) : '';

    // Cross-check WhatsApp Store cache, contactDirectory, and unreadMap so offscreen/old chats
    // ALWAYS record their true unreadCount & authoritative message timestamp!
    const storeChat = findStoreChatForContact(name, phone);
    const storeUnread = storeChat ? Math.max(0, Number(storeChat.unreadCount || 0)) : 0;
    const storeLastMsgMs =
      storeChat && Number(storeChat.lastMsgTimeSec || 0) > 0
        ? Number(storeChat.lastMsgTimeSec) * 1000
        : 0;
    const storePreview = storeChat ? normalizeSnapshotText(sanitizePreviewText(storeChat.lastMsgPreview || '')) : '';
    const storeTime = storeChat ? normalizeSnapshotText(formatShortTimeFromSec(storeChat.lastMsgTimeSec)) : '';

    const dir = findDirectoryEntryForContact(name, phone);
    const dirUnread = dir ? Math.max(0, Number(dir.lastDomUnread || 0)) : 0;
    const dirTimeMs = dir && Number(dir.lastMessageTimeMs || 0) > 0 ? Number(dir.lastMessageTimeMs) : 0;

    let mapUnread = 0;
    const candidateKeys = getManualAttendanceKeysForContact(name, phone);
    cachedClaims.forEach((claim) => {
      if (claimMatchesContact(claim, name, phone) && claim.protocol && !candidateKeys.includes(claim.protocol)) {
        candidateKeys.push(claim.protocol);
      }
    });
    candidateKeys.forEach((k) => {
      const entry = cachedUnreadMap && cachedUnreadMap[k];
      if (entry && Number(entry.unreadCount || 0) > mapUnread) {
        mapUnread = Number(entry.unreadCount || 0);
      }
    });

    const parsedFallbackMs =
      parseWhatsAppTimeToMs(rowTime || mainTime || (dir && dir.lastMessageTime) || '') || 0;
    const snapshotLastMsgMs = storeLastMsgMs || parsedFallbackMs || dirTimeMs || 0;

    return {
      markedAtMs: Date.now(),
      snapshotLastMsgMs,
      snapshotRowPreview: rowPreview || storePreview || normalizeSnapshotText(dir && dir.lastMessagePreview),
      snapshotRowTime: rowTime || storeTime || normalizeSnapshotText(dir && dir.lastMessageTime),
      snapshotMainPreview: mainPreview || rowPreview || storePreview || normalizeSnapshotText(dir && dir.lastMessagePreview),
      snapshotMainTime: mainTime || rowTime || storeTime || normalizeSnapshotText(dir && dir.lastMessageTime),
      snapshotStorePreview: storePreview,
      snapshotStoreTime: storeTime,
      snapshotUnread: Math.max(rowUnread, storeUnread, dirUnread, mapUnread),
    };
  }

  function hasNewIncomingSinceSnapshot(entry, meta, source, contactName, contactPhone) {
    if (!entry || !meta) return false;
    if (meta.isFromMe) return false;

    const markedMs = Number(
      entry.markedAtMs ||
        (entry.markedAt ? Date.parse(entry.markedAt) : 0) ||
        (entry.dismissedAt ? Date.parse(entry.dismissedAt) : 0) ||
        0
    );
    const snapLastMsgMs = Number(entry.snapshotLastMsgMs || 0);
    const unread = Math.max(0, Number(meta.unreadCount || 0));
    const snapUnread = Math.max(0, Number(entry.snapshotUnread || 0));
    const rawTimeText = String(meta.timeText || '').trim();
    const livePrev = normalizeSnapshotText(meta.preview);
    const liveTime = normalizeSnapshotText(rawTimeText);

    const lookupName = contactName || entry.name || '';
    const lookupPhone = contactPhone || entry.phone || '';
    const storeChat = lookupName || lookupPhone ? findStoreChatForContact(lookupName, lookupPhone) : null;
    const storeLastMsgMs =
      storeChat && Number(storeChat.lastMsgTimeSec || 0) > 0
        ? Number(storeChat.lastMsgTimeSec) * 1000
        : 0;
    const storeUnread = storeChat ? Math.max(0, Number(storeChat.unreadCount || 0)) : 0;

    // 1. Explicit authoritative Store timestamp (passed directly by syncChatFeedFromStore)
    const explicitExactMs = Number(meta.exactTimeMs || 0);
    if (explicitExactMs > 0) {
      if (markedMs > 0 && explicitExactMs <= markedMs + 2000) return false;
      if (snapLastMsgMs > 0 && explicitExactMs <= snapLastMsgMs + 1000) return false;
      if (markedMs > 0 && explicitExactMs > markedMs + 2000) return true;
    }

    // 2. Past-day label guard ("quinta-feira", "ontem", "20/11", etc.):
    //    If Respondido was clicked AFTER that past day ended, an old message can NEVER wake it up!
    if (rawTimeText && isPastDayTimeLabel(rawTimeText)) {
      const pastEndMs = getPastDayEndMs(rawTimeText);
      if (markedMs > 0 && pastEndMs > 0 && markedMs > pastEndMs) {
        return false;
      }
    }

    // 3. Same-day clock time guard ("14:22"):
    //    If the message clock time is strictly earlier than when Respondido was clicked, it's older!
    const parsedClockMs = rawTimeText ? parseTodayTimeToMs(rawTimeText) : null;
    if (parsedClockMs && markedMs > 0 && parsedClockMs < markedMs - 120000) {
      return false;
    }

    // 4. Cross-check Store cache to stop old unread counts (e.g. 3 unread from Thursday) from false-waking,
    //    while still allowing a brand-new DOM message (today's clock >= markedMs OR unread > storeUnread) to wake in 0ms!
    const domShowsNewerClockToday = Boolean(parsedClockMs && markedMs > 0 && parsedClockMs >= markedMs - 60000);
    const domShowsMoreUnreadThanStore = unread > 0 && storeChat && unread > storeUnread;
    if (storeLastMsgMs > 0 && markedMs > 0 && storeLastMsgMs <= markedMs + 2000) {
      if (!domShowsNewerClockToday && !domShowsMoreUnreadThanStore) {
        return false;
      }
    }

    // 5. Unread count increase check (only if not blocked as an old message above)
    if (unread > snapUnread) {
      if (!rawTimeText) {
        const dir = findDirectoryEntryForContact(lookupName, lookupPhone);
        if (dir && dir.lastMessageTime && isPastDayTimeLabel(dir.lastMessageTime)) {
          const pastEndMs = getPastDayEndMs(dir.lastMessageTime);
          if (markedMs > 0 && pastEndMs > 0 && markedMs > pastEndMs && !domShowsMoreUnreadThanStore) {
            return false;
          }
        }
      }
      return true;
    }

    // 6. Preview / time change check (protected against cross-source format mismatches like "0:34" vs "🎤 Áudio")
    const snapPrev =
      source === 'main'
        ? entry.snapshotMainPreview || entry.snapshotRowPreview || ''
        : entry.snapshotRowPreview || entry.snapshotMainPreview || '';
    const snapTime =
      source === 'main'
        ? entry.snapshotMainTime || entry.snapshotRowTime || ''
        : entry.snapshotRowTime || entry.snapshotMainTime || '';

    const knownSnapPrevs = [
      entry.snapshotRowPreview,
      entry.snapshotMainPreview,
      entry.snapshotStorePreview,
    ].filter(Boolean);
    const knownSnapTimes = [
      entry.snapshotRowTime,
      entry.snapshotMainTime,
      entry.snapshotStoreTime,
    ].filter(Boolean);

    if (livePrev && snapPrev && !knownSnapPrevs.includes(livePrev)) {
      if (!(isAudioOrGenericMediaPreview(livePrev) && isAudioOrGenericMediaPreview(snapPrev))) {
        return true;
      }
    }
    if (liveTime && snapTime && !knownSnapTimes.includes(liveTime)) {
      const eitherPastDay =
        isPastDayTimeLabel(rawTimeText) || knownSnapTimes.some((t) => isPastDayTimeLabel(t));
      if (!eitherPastDay) {
        return true;
      }
    }
    return false;
  }

  function findIgnoredContactEntry(name, phone) {
    for (const entry of Object.values(cachedIgnoredContactsMap || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        return entry;
      }
    }
    return null;
  }

  function setIgnoredContactForActiveChat(contact, primaryClaim, category) {
    const name = (contact && contact.nome) || (primaryClaim && primaryClaim.clientName) || '';
    const phone = (contact && contact.telefone) || (primaryClaim && (primaryClaim.whatsappPhone || primaryClaim.clientPhone)) || '';
    const key = buildContactKey(name, phone);
    if (!key) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    const nowIso = new Date().toISOString();
    const catLabel = String(category || 'Outro').trim();
    const nextIgnored = {
      ...(cachedIgnoredContactsMap || {}),
      [key]: {
        key,
        name: name || phone,
        phone: phone || '',
        category: catLabel,
        ignoredAt: nowIso,
      },
    };
    cachedIgnoredContactsMap = nextIgnored;
    chrome.storage.local.set({ ignoredContactsMap: nextIgnored });

    // Clean out of active attendance queues immediately
    const keysToRemove = getManualAttendanceKeysForContact(name, phone);
    if (primaryClaim && primaryClaim.protocol && !keysToRemove.includes(primaryClaim.protocol)) {
      keysToRemove.push(primaryClaim.protocol);
    }
    const nextManual = { ...cachedManualAttendance };
    const nextUnread = { ...cachedUnreadMap };
    keysToRemove.forEach((k) => {
      delete nextManual[k];
      delete nextUnread[k];
    });
    cachedManualAttendance = nextManual;
    cachedUnreadMap = nextUnread;
    clearWaitingClientForContact(name, phone);
    clearMarkedRepliedForContact(name, phone);
    clearDismissedQueueForContact(name, phone);
    saveContactDirectoryEntry(name, phone, { awaitingReplySince: null, lastDomUnread: 0 }, false);

    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'SF_FINALIZE_ATTENDANCE', keys: keysToRemove });
    } else {
      chrome.storage.local.set({ manualAttendance: nextManual, unreadMap: nextUnread });
    }

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    showToast('"' + (name || phone) + '" marcado como ' + catLabel + ' (fora do ciclo do CRM).');
  }

  function removeIgnoredContact(name, phone, explicitKey) {
    const nextMap = { ...(cachedIgnoredContactsMap || {}) };
    let changed = false;
    if (explicitKey && nextMap[explicitKey]) {
      delete nextMap[explicitKey];
      changed = true;
    }
    for (const [k, entry] of Object.entries(nextMap)) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        delete nextMap[k];
        changed = true;
      }
    }
    if (changed) {
      cachedIgnoredContactsMap = nextMap;
      chrome.storage.local.set({ ignoredContactsMap: nextMap }, () => {
        if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'SF_REFRESH_BADGE' });
        }
      });
      lastHeaderSignature = '';
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      showToast('"' + (name || phone || 'Contato') + '" voltou a ser monitorado pelo CRM.');
    }
    return changed;
  }

  function openIgnoreContactModal(contact, primaryClaim) {
    const name = (contact && contact.nome) || (primaryClaim && primaryClaim.clientName) || '';
    const phone = (contact && contact.telefone) || (primaryClaim && (primaryClaim.whatsappPhone || primaryClaim.clientPhone)) || '';
    if (!name && !phone) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    const existing = document.getElementById('sf-ignore-modal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-ignore-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card" style="width:420px;">
        <h3 class="sf-modal-title">Não monitorar no SinistroFlow</h3>
        <p class="sf-modal-sub">
          <strong>\${escapeHtml(name || phone)}</strong> não entrará automaticamente em <strong>Em Atendimento</strong> nem gerará alertas de mensagem. Você pode reativar quando quiser.
        </p>
        <div class="sf-ignore-cat-grid">
          <button type="button" class="sf-ignore-cat-btn" data-cat="Oficina">
            <span class="sf-ignore-cat-title">Oficina</span>
            <span class="sf-ignore-cat-desc">Funilaria, mecânica, vidro ou parceiro</span>
          </button>
          <button type="button" class="sf-ignore-cat-btn" data-cat="Perito">
            <span class="sf-ignore-cat-title">Perito / Vistoria</span>
            <span class="sf-ignore-cat-desc">Vistoriador, regulador ou sindicância</span>
          </button>
          <button type="button" class="sf-ignore-cat-btn" data-cat="Colega">
            <span class="sf-ignore-cat-title">Colega / Corretora</span>
            <span class="sf-ignore-cat-desc">Equipe interna, produtor ou comercial</span>
          </button>
          <button type="button" class="sf-ignore-cat-btn" data-cat="Fornecedor">
            <span class="sf-ignore-cat-title">Fornecedor / Outro</span>
            <span class="sf-ignore-cat-desc">Guincho, seguradora ou contato pessoal</span>
          </button>
        </div>
        <div class="sf-modal-actions" style="margin-top:14px;">
          <button type="button" class="sf-btn-cancel" id="sf-ignore-cancel">Cancelar</button>
        </div>
      </div>
    \`;
    document.body.appendChild(backdrop);

    backdrop.querySelectorAll('.sf-ignore-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.getAttribute('data-cat') || 'Outro';
        backdrop.remove();
        setIgnoredContactForActiveChat(contact, primaryClaim, cat);
      });
    });
    document.getElementById('sf-ignore-cancel').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
  }

  function openIgnoredListModal() {
    const existing = document.getElementById('sf-ignored-list-modal');
    if (existing) existing.remove();

    const entries = Object.values(cachedIgnoredContactsMap || {}).sort((a, b) =>
      String((b && b.ignoredAt) || '').localeCompare(String((a && a.ignoredAt) || ''))
    );

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-ignored-list-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card" style="width:460px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <h3 class="sf-modal-title" style="margin:0;">Contatos fora do ciclo do CRM (\${entries.length})</h3>
          <button type="button" class="sf-btn-cancel" id="sf-ignored-list-close">Fechar</button>
        </div>
        <p class="sf-modal-sub">
          Oficinas, peritos e colegas listados abaixo não entram em Em Atendimento ao responder no WhatsApp.
        </p>
        <div id="sf-ignored-list-body" style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-top:8px;"></div>
      </div>
    \`;
    document.body.appendChild(backdrop);

    const bodyEl = document.getElementById('sf-ignored-list-body');
    if (entries.length === 0) {
      bodyEl.innerHTML =
        '<div style="padding:18px 8px;text-align:center;font-size:12px;color:#64748b;">Nenhum contato ignorado no momento.</div>';
    } else {
      entries.forEach((entry) => {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:7px;background:#f8fafc;';
        row.innerHTML = \`
          <div style="min-width:0;">
            <div style="font-size:12.5px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">\${escapeHtml(entry.name || entry.phone)}</div>
            <div style="font-size:11px;color:#64748b;margin-top:1px;">
              <span style="display:inline-block;padding:1px 6px;border-radius:4px;background:#e2e8f0;color:#334155;font-weight:600;margin-right:4px;">\${escapeHtml(entry.category || 'Ignorado')}</span>
              \${entry.phone ? escapeHtml(entry.phone) : ''}
            </div>
          </div>
          <button type="button" class="sf-crm-btn" data-restore="1">Monitorar</button>
        \`;
        row.querySelector('[data-restore="1"]').addEventListener('click', () => {
          removeIgnoredContact(entry.name, entry.phone, entry.key);
          openIgnoredListModal();
        });
        bodyEl.appendChild(row);
      });
    }

    document.getElementById('sf-ignored-list-close').addEventListener('click', () => backdrop.remove());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
  }

  function findMarkedRepliedEntry(name, phone) {
    for (const entry of Object.values(cachedMarkedRepliedMap || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        return entry;
      }
    }
    return null;
  }

  function clearMarkedRepliedForContact(name, phone) {
    const nextMap = { ...(cachedMarkedRepliedMap || {}) };
    let changed = false;
    for (const [k, entry] of Object.entries(nextMap)) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        delete nextMap[k];
        changed = true;
      }
    }
    if (changed) {
      cachedMarkedRepliedMap = nextMap;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ markedRepliedMap: nextMap });
      }
      lastHeaderSignature = '';
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
    }
    return changed;
  }

  function toggleMarkedRepliedForActiveChat(contact, primaryClaim) {
    const name = (contact && contact.nome) || (primaryClaim && primaryClaim.clientName) || '';
    const phone = (contact && contact.telefone) || (primaryClaim && (primaryClaim.whatsappPhone || primaryClaim.clientPhone)) || '';
    const key = buildContactKey(name, phone);
    if (!key) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    const existing = findMarkedRepliedEntry(name, phone);
    if (existing) {
      clearMarkedRepliedForContact(name, phone);
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      showToast('"' + (name || phone) + '" voltou ao monitoramento normal de resposta.');
      return;
    }

    // Keep contact in Em Atendimento without red "Sem resposta" alert until a truly NEW incoming msg arrives
    const hasClaim = Boolean(primaryClaim);
    const hasManual = Boolean(findManualAttendanceForContact(name, phone));
    const nowIso = new Date().toISOString();
    if (!hasClaim && !hasManual && !isActiveChatGroup() && !findIgnoredContactEntry(name, phone)) {
      const nextManual = {
        ...cachedManualAttendance,
        [key]: {
          key,
          name: name || phone,
          phone: phone || '',
          startedAt: nowIso,
          lastActivityAt: nowIso,
        },
      };
      cachedManualAttendance = nextManual;
      chrome.storage.local.set({ manualAttendance: nextManual });
    }

    clearWaitingClientForContact(name, phone);
    clearDismissedQueueForContact(name, phone);

    const snap = captureLiveMessageSnapshotForContact(name, phone);
    const nextReplied = {
      ...(cachedMarkedRepliedMap || {}),
      [key]: {
        key,
        name: name || phone,
        phone: phone || '',
        markedAt: nowIso,
        ...snap,
      },
    };
    cachedMarkedRepliedMap = nextReplied;

    // Clear any active unread keys, local Store unread badge & awaitingReplySince immediately
    // (snapshot was already captured above with the true pre-clear unread count)
    clearStoreFeedUnreadForContact(name, phone);
    const keysToMarkRead = getManualAttendanceKeysForContact(name, phone);
    if (primaryClaim && primaryClaim.protocol) keysToMarkRead.push(primaryClaim.protocol);
    keysToMarkRead.forEach((k) => delete cachedUnreadMap[k]);

    saveContactDirectoryEntry(
      name,
      phone,
      { awaitingReplySince: null, lastDomUnread: 0 },
      false
    );

    chrome.storage.local.set({ markedRepliedMap: nextReplied }, () => {
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ type: 'SF_MARK_KEY_READ', keys: keysToMarkRead });
        chrome.runtime.sendMessage({ type: 'SF_REFRESH_BADGE' });
      }
    });

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    showToast('"' + (name || phone) + '" marcado como respondido (aguardando nova mensagem).');
  }

  function findDismissedQueueEntry(name, phone) {
    for (const entry of Object.values(cachedDismissedQueueMap || {})) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        return entry;
      }
    }
    return null;
  }

  function clearDismissedQueueForContact(name, phone) {
    const nextMap = { ...(cachedDismissedQueueMap || {}) };
    let changed = false;
    for (const [k, entry] of Object.entries(nextMap)) {
      if (entry && contactMatchesTarget(entry.name, entry.phone, name, phone)) {
        delete nextMap[k];
        changed = true;
      }
    }
    if (changed) {
      cachedDismissedQueueMap = nextMap;
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ dismissedQueueMap: nextMap }, () => {
          if (chrome.runtime && chrome.runtime.sendMessage) {
            chrome.runtime.sendMessage({ type: 'SF_REFRESH_BADGE' });
          }
        });
      }
      lastHeaderSignature = '';
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
    }
    return changed;
  }

  function resetChatToNew(contact, primaryClaim, manualAtt) {
    const name =
      (contact && contact.nome) ||
      (manualAtt && manualAtt.name) ||
      (primaryClaim && (primaryClaim.whatsappAlias || primaryClaim.clientName)) ||
      '';
    const phone =
      (contact && contact.telefone) ||
      (manualAtt && manualAtt.phone) ||
      (primaryClaim && (primaryClaim.whatsappPhone || primaryClaim.clientPhone)) ||
      '';
    const key = buildContactKey(name, phone) || (manualAtt && manualAtt.key) || '';
    if (!key) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    const keysToRemove = getManualAttendanceKeysForContact(name, phone);
    if (manualAtt && manualAtt.key && !keysToRemove.includes(manualAtt.key)) {
      keysToRemove.push(manualAtt.key);
    }
    if (primaryClaim && primaryClaim.protocol && !keysToRemove.includes(primaryClaim.protocol)) {
      keysToRemove.push(primaryClaim.protocol);
    }

    const nextManual = { ...cachedManualAttendance };
    const nextUnread = { ...cachedUnreadMap };
    keysToRemove.forEach((k) => {
      delete nextManual[k];
      delete nextUnread[k];
    });
    cachedManualAttendance = nextManual;
    cachedUnreadMap = nextUnread;

    clearWaitingClientForContact(name, phone);
    clearMarkedRepliedForContact(name, phone);
    saveContactDirectoryEntry(
      name,
      phone,
      { awaitingReplySince: null, lastDomUnread: 0 },
      false
    );

    // If contact also has a SinistroFlow claim, temporarily step out of the WhatsApp attendance queue
    // until a new incoming message arrives or the operator replies again.
    if (primaryClaim) {
      const snap = captureLiveMessageSnapshotForContact(name, phone);
      clearStoreFeedUnreadForContact(name, phone);
      const nextDismissed = {
        ...(cachedDismissedQueueMap || {}),
        [key]: {
          key,
          name: name || phone,
          phone: phone || '',
          dismissedAt: new Date().toISOString(),
          ...snap,
        },
      };
      cachedDismissedQueueMap = nextDismissed;
      chrome.storage.local.set({ dismissedQueueMap: nextDismissed });
    } else {
      clearStoreFeedUnreadForContact(name, phone);
    }

    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'SF_FINALIZE_ATTENDANCE', keys: keysToRemove });
    } else {
      chrome.storage.local.set({ manualAttendance: nextManual, unreadMap: nextUnread });
    }

    lastHeaderSignature = '';
    lastFilterBarSignature = '';
    lastCrmListSignature = '';
    renderFilterBar();
    applyChatListFilteringAndRowBadges();
    renderHeaderCluster();
    if (document.getElementById(KANBAN_ID)) {
      openKanbanOverlay();
    }
    showToast('"' + (name || phone) + '" voltou para Novo e saiu da fila Em Atendimento.');
  }

  function formatShortTimeFromSec(tsSec) {
    const sec = Number(tsSec || 0);
    if (!sec) return '';
    const d = new Date(sec * 1000);
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function isContactAlreadyTrackedInAttendance(name, phone) {
    if (findIgnoredContactEntry(name, phone)) return false;
    const hasClaim = cachedClaims.some((c) => claimMatchesContact(c, name, phone));
    if (hasClaim && !findDismissedQueueEntry(name, phone)) return true;
    if (findManualAttendanceForContact(name, phone)) return true;
    return false;
  }

  function countPendingUnreadFeedChats() {
    if (!Array.isArray(storeChatFeedCache) || storeChatFeedCache.length === 0) return 0;
    let count = 0;
    for (let i = 0; i < storeChatFeedCache.length; i++) {
      const ch = storeChatFeedCache[i];
      if (!ch || !(ch.unreadCount > 0)) continue;
      if (findIgnoredContactEntry(ch.name, ch.phone)) continue;
      if (isContactAlreadyTrackedInAttendance(ch.name, ch.phone)) continue;
      count++;
    }
    return count;
  }

  function enrollContactsIntoAttendance(items, sourceTag) {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 0) return 0;

    const nextManual = { ...cachedManualAttendance };
    const nextDismissed = { ...cachedDismissedQueueMap };
    let dismissedChanged = false;
    let addedCount = 0;
    const nowIso = new Date().toISOString();

    list.forEach((raw) => {
      if (!raw) return;
      const rawName = String(raw.name || raw.nome || '').trim();
      const rawPhone = raw.phone ? (formatPhoneDisplay(raw.phone) || String(raw.phone).trim()) : String(raw.telefone || '').trim();
      if (!rawName && !rawPhone) return;
      if (isInvalidContactText(rawName) && !rawPhone) return;
      if (findIgnoredContactEntry(rawName, rawPhone)) return;

      // Clear any dismissed queue marker so active claims return to Em Atendimento immediately
      for (const [dk, dv] of Object.entries(nextDismissed)) {
        if (dv && contactMatchesTarget(dv.name, dv.phone, rawName, rawPhone)) {
          delete nextDismissed[dk];
          dismissedChanged = true;
        }
      }

      const key = buildContactKey(rawName, rawPhone);
      if (!key) return;

      const lastMsgMs =
        raw.lastMsgTimeSec && Number(raw.lastMsgTimeSec) > 0
          ? Number(raw.lastMsgTimeSec) * 1000
          : null;
      const cleanPreview = raw.lastMsgPreview ? sanitizePreviewText(raw.lastMsgPreview) : '';
      const timeLabel = raw.lastMsgTime || (raw.lastMsgTimeSec ? formatShortTimeFromSec(raw.lastMsgTimeSec) : '');
      const fromMe = Boolean(raw.lastMsgFromMe);
      const unread = fromMe ? 0 : Math.max(0, Number(raw.unreadCount || 0));
      const existingDir = findDirectoryEntryForContact(rawName || rawPhone, rawPhone);
      const timerState = resolveResponseTimerState(existingDir, {
        source: lastMsgMs ? 'store' : 'row',
        isFromMe: fromMe,
        unreadCount: unread,
        preview: cleanPreview,
        timeText: timeLabel,
        exactTimeMs: lastMsgMs || 0,
      });

      const metaPatch = {
        avatarUrl: raw.avatarUrl || undefined,
        lastMessagePreview: cleanPreview || undefined,
        lastMessageTime: timeLabel || undefined,
        ...timerState,
      };
      if (timerState.lastMessageFromMe) {
        clearContactUnreadLocallyAndNotify(rawName || rawPhone, rawPhone);
      }
      saveContactDirectoryEntry(rawName || rawPhone, rawPhone, metaPatch, true);

      const hasActiveClaim = cachedClaims.some((c) => claimMatchesContact(c, rawName, rawPhone));
      if (hasActiveClaim) {
        addedCount++;
        return;
      }

      const existingAtt = findManualAttendanceForContact(rawName, rawPhone);
      if (existingAtt) {
        nextManual[existingAtt.key] = {
          ...existingAtt,
          name: rawName || existingAtt.name,
          phone: rawPhone || existingAtt.phone,
          lastActivityAt: lastMsgMs ? new Date(lastMsgMs).toISOString() : nowIso,
        };
        return;
      }

      nextManual[key] = {
        key,
        name: rawName || rawPhone,
        phone: rawPhone || '',
        startedAt: nowIso,
        lastActivityAt: lastMsgMs ? new Date(lastMsgMs).toISOString() : nowIso,
        source: sourceTag || 'manual-import',
      };
      addedCount++;
    });

    if (dismissedChanged) {
      cachedDismissedQueueMap = nextDismissed;
      chrome.storage.local.set({ dismissedQueueMap: nextDismissed });
    }

    if (addedCount > 0 || dismissedChanged) {
      cachedManualAttendance = nextManual;
      chrome.storage.local.set({ manualAttendance: nextManual }, () => {
        if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ type: 'SF_REFRESH_BADGE' });
        }
      });
      lastHeaderSignature = '';
      lastFilterBarSignature = '';
      lastCrmListSignature = '';
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      scanWhatsAppUnreadChats();
    }

    return addedCount;
  }

  function addActiveChatToAttendance(contact, primaryClaim) {
    if (isActiveChatGroup()) {
      showToast('Grupos não entram na fila individual Em Atendimento.');
      return;
    }
    const baseName =
      (contact && contact.nome) ||
      (primaryClaim && (primaryClaim.whatsappAlias || primaryClaim.clientName)) ||
      '';
    const basePhone =
      (contact && contact.telefone) ||
      (primaryClaim && (primaryClaim.whatsappPhone || primaryClaim.clientPhone)) ||
      '';
    if (!baseName && !basePhone) {
      showToast('Abra uma conversa individual no WhatsApp Web primeiro.');
      return;
    }

    resolveActiveContactWithPhoneAsync()
      .catch(() => ({ nome: baseName, telefone: basePhone }))
      .then((resolved) => {
        const nome = (resolved && resolved.nome) || baseName;
        const telefone = (resolved && resolved.telefone) || basePhone;
        const avatarUrl =
          extractAvatarUrlFromElement(getHeaderEl()) ||
          getBestAvatarForContact(nome, telefone) ||
          '';
        const feedMatch = (storeChatFeedCache || []).find((ch) =>
          contactMatchesTarget(ch.name, ch.phone, nome, telefone)
        );
        const mainMeta = extractLatestMainMessageMeta();
        const enrolled = enrollContactsIntoAttendance(
          [
            {
              name: nome,
              phone: telefone,
              avatarUrl: (feedMatch && feedMatch.avatarUrl) || avatarUrl,
              lastMsgTimeSec: feedMatch ? feedMatch.lastMsgTimeSec : 0,
              lastMsgTime: mainMeta ? mainMeta.timeText : '',
              lastMsgPreview:
                (feedMatch && feedMatch.lastMsgPreview) ||
                (mainMeta && mainMeta.preview) ||
                '',
              lastMsgFromMe:
                feedMatch !== undefined
                  ? Boolean(feedMatch.lastMsgFromMe)
                  : Boolean(mainMeta && mainMeta.isFromMe),
              unreadCount: feedMatch ? Number(feedMatch.unreadCount || 0) : 0,
            },
          ],
          'manual-button'
        );
        if (enrolled > 0) {
          showToast('"' + (nome || telefone) + '" adicionado à aba Em Atendimento.');
        } else {
          showToast('"' + (nome || telefone) + '" já está em Em Atendimento.');
        }
      });
  }

  function collectRecentChatsFromDomFallback() {
    const paneSide = document.getElementById('pane-side');
    if (!paneSide) return [];
    const rows = getChatListRows(paneSide);
    const out = [];
    rows.forEach(({ row }) => {
      const title = extractRowTitle(row);
      if (!title || isInvalidContactText(title)) return;
      const meta = extractRowMessageMeta(row);
      const avatarUrl = extractAvatarUrlFromElement(row);
      const phone = formatPhoneDisplay(title);
      out.push({
        jid: '',
        name: title,
        phone: phone || '',
        avatarUrl: avatarUrl || '',
        unreadCount: Number(meta.unreadCount || 0),
        lastMsgTimeSec: 0,
        lastMsgTime: meta.timeText || '',
        lastMsgPreview: meta.preview || '',
        lastMsgFromMe: Boolean(meta.isFromMe),
        archived: false,
      });
    });
    return out;
  }

  function openFeedAndImportModal() {
    const existing = document.getElementById('sf-feed-modal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-feed-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-feed-modal-card">
        <h3 class="sf-modal-title">Alimentar Fila Em Atendimento</h3>
        <p class="sf-modal-subtitle">Adicione clientes anteriores ao sistema ou conversas não lidas recebidas enquanto o navegador estava fechado.</p>
        <label class="sf-feed-toggle-box">
          <input type="checkbox" id="sf-feed-auto-toggle" \${cachedAutoFeedUnread ? 'checked' : ''} />
          <div style="font-size:11.5px;line-height:1.4;color:#1e293b;">
            <strong>Entrada automática ao receber nova mensagem</strong><br/>
            <span style="color:#64748b;">Conversas individuais não lidas entram automaticamente na aba Em Atendimento (inclusive ao reabrir o Chrome). Grupos e contatos em <strong>Não monitorar</strong> nunca entram.</span>
          </div>
        </label>
        <div class="sf-feed-tabs">
          <button type="button" class="sf-feed-tab is-active" id="sf-feed-tab-unread">Não lidas</button>
          <button type="button" class="sf-feed-tab" id="sf-feed-tab-all">Antes do sistema / Recentes</button>
          <button type="button" class="sf-crm-btn" id="sf-feed-refresh-btn" style="margin-left:auto;">Atualizar</button>
        </div>
        <input type="text" class="sf-input" id="sf-feed-search" placeholder="Buscar cliente por nome, número ou última mensagem..." style="margin-bottom:8px;" />
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <button type="button" class="sf-crm-btn" id="sf-feed-sel-unread">Selecionar não lidas</button>
          <button type="button" class="sf-crm-btn" id="sf-feed-sel-visible">Selecionar visíveis</button>
          <button type="button" class="sf-crm-btn" id="sf-feed-sel-clear">Limpar</button>
        </div>
        <div class="sf-feed-list" id="sf-feed-list">
          <div class="sf-crm-empty">Carregando conversas do WhatsApp Web...</div>
        </div>
        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-feed-close">Fechar</button>
          <button type="button" class="sf-btn-confirm" id="sf-feed-confirm">Adicionar selecionadas (0)</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const autoToggle = document.getElementById('sf-feed-auto-toggle');
    const tabUnread = document.getElementById('sf-feed-tab-unread');
    const tabAll = document.getElementById('sf-feed-tab-all');
    const refreshBtn = document.getElementById('sf-feed-refresh-btn');
    const searchInput = document.getElementById('sf-feed-search');
    const listEl = document.getElementById('sf-feed-list');
    const confirmBtn = document.getElementById('sf-feed-confirm');

    let activeTab = 'unread';
    let candidates = [];
    const selectedKeys = new Set();

    const getCandidateKey = (ch) =>
      ch.jid || buildContactKey(ch.name, ch.phone) || ('raw:' + normalizeText(ch.name));

    const buildCandidatesFromFeed = (rawFeed) => {
      const seen = new Set();
      const filtered = [];
      (rawFeed || []).forEach((ch) => {
        if (!ch || (!ch.name && !ch.phone)) return;
        if (isInvalidContactText(ch.name) && !ch.phone) return;
        if (findIgnoredContactEntry(ch.name, ch.phone)) return;
        if (isContactAlreadyTrackedInAttendance(ch.name, ch.phone)) return;
        const k = getCandidateKey(ch);
        if (!k || seen.has(k)) return;
        seen.add(k);
        filtered.push(ch);
      });
      return filtered;
    };

    const getVisibleCandidates = () => {
      const q = normalizeText(searchInput.value || '');
      return candidates.filter((ch) => {
        if (activeTab === 'unread' && !(ch.unreadCount > 0)) return false;
        if (!q) return true;
        return (
          normalizeText(ch.name).includes(q) ||
          normalizePhoneDigits(ch.phone).includes(q.replace(/\\D/g, '') || '__nomatch__') ||
          normalizeText(ch.lastMsgPreview).includes(q)
        );
      });
    };

    const updateConfirmBtn = () => {
      confirmBtn.textContent = 'Adicionar selecionadas (' + selectedKeys.size + ')';
      confirmBtn.disabled = selectedKeys.size === 0;
      confirmBtn.style.opacity = selectedKeys.size === 0 ? '0.55' : '1';
    };

    const renderList = () => {
      const unreadTotal = candidates.filter((c) => c.unreadCount > 0).length;
      tabUnread.textContent = 'Não lidas (' + unreadTotal + ')';
      tabAll.textContent = 'Antes do sistema / Recentes (' + candidates.length + ')';
      tabUnread.classList.toggle('is-active', activeTab === 'unread');
      tabAll.classList.toggle('is-active', activeTab === 'all');

      const visible = getVisibleCandidates();
      listEl.innerHTML = '';

      if (visible.length === 0) {
        listEl.innerHTML =
          '<div class="sf-crm-empty">' +
          (activeTab === 'unread'
            ? 'Nenhuma conversa não lida fora da fila no momento.<br/>Clique em <strong>Antes do sistema / Recentes</strong> para importar clientes antigos.'
            : 'Nenhuma conversa recente disponível para importação.') +
          '</div>';
        updateConfirmBtn();
        return;
      }

      visible.forEach((ch) => {
        const k = getCandidateKey(ch);
        const isSel = selectedKeys.has(k);
        const phoneDisplay = ch.phone ? (formatPhoneDisplay(ch.phone) || ch.phone) : '';
        const timeStr = ch.lastMsgTime || formatShortTimeFromSec(ch.lastMsgTimeSec);
        const preview = sanitizePreviewText(ch.lastMsgPreview || '') || phoneDisplay || 'Conversa individual';
        const avatar = ch.avatarUrl || getBestAvatarForContact(ch.name, ch.phone) || '';
        const initial = String(ch.name || phoneDisplay || '?').trim().charAt(0).toUpperCase();

        const row = document.createElement('div');
        row.className = 'sf-feed-row' + (isSel ? ' is-selected' : '');
        row.innerHTML =
          '<input type="checkbox" ' +
          (isSel ? 'checked' : '') +
          ' />' +
          '<div class="sf-feed-avatar">' +
          (avatar && isValidAvatarUrl(avatar)
            ? '<img src="' + escapeHtml(avatar) + '" alt="" />'
            : escapeHtml(initial)) +
          '</div>' +
          '<div class="sf-feed-info">' +
          '<div class="sf-feed-top">' +
          '<span class="sf-feed-name">' +
          escapeHtml(ch.name || phoneDisplay) +
          '</span>' +
          '<div style="display:flex;align-items:center;gap:5px;">' +
          (ch.unreadCount > 0
            ? '<span class="sf-feed-pill-unread">' + ch.unreadCount + ' não lida(s)</span>'
            : '') +
          (timeStr ? '<span class="sf-feed-time">' + escapeHtml(timeStr) + '</span>' : '') +
          '</div>' +
          '</div>' +
          '<div class="sf-feed-sub">' +
          escapeHtml((phoneDisplay && ch.name !== phoneDisplay ? phoneDisplay + ' · ' : '') + preview) +
          '</div>' +
          '</div>';

        const cb = row.querySelector('input');
        const setChecked = (checked) => {
          if (checked) selectedKeys.add(k);
          else selectedKeys.delete(k);
          cb.checked = checked;
          row.classList.toggle('is-selected', checked);
          updateConfirmBtn();
        };
        cb.addEventListener('click', (e) => {
          e.stopPropagation();
          setChecked(cb.checked);
        });
        row.addEventListener('click', () => setChecked(!selectedKeys.has(k)));
        listEl.appendChild(row);
      });

      updateConfirmBtn();
    };

    const loadCandidates = () => {
      listEl.innerHTML = '<div class="sf-crm-empty">Buscando conversas no WhatsApp Web...</div>';
      requestWaStore('GET_CHAT_FEED', { limit: 180 }, 4500).then((res) => {
        let rawList = [];
        if (res && res.ok && Array.isArray(res.chats) && res.chats.length > 0) {
          storeChatFeedCache = res.chats;
          rawList = res.chats;
        } else if (storeChatFeedCache.length > 0) {
          rawList = storeChatFeedCache;
        } else {
          rawList = collectRecentChatsFromDomFallback();
        }
        candidates = buildCandidatesFromFeed(rawList);
        const unreadCount = candidates.filter((c) => c.unreadCount > 0).length;
        if (unreadCount === 0) activeTab = 'all';
        renderList();
      });
    };

    autoToggle.addEventListener('change', () => {
      cachedAutoFeedUnread = Boolean(autoToggle.checked);
      chrome.storage.local.set({ autoFeedUnread: cachedAutoFeedUnread });
      showToast(
        cachedAutoFeedUnread
          ? 'Entrada automática ativada para novas mensagens individuais.'
          : 'Entrada automática desativada.'
      );
      if (cachedAutoFeedUnread) {
        syncChatFeedFromStore('toggle-enabled');
      }
    });

    tabUnread.addEventListener('click', () => {
      activeTab = 'unread';
      renderList();
    });
    tabAll.addEventListener('click', () => {
      activeTab = 'all';
      renderList();
    });
    searchInput.addEventListener('input', () => renderList());
    refreshBtn.addEventListener('click', () => loadCandidates());

    document.getElementById('sf-feed-sel-unread').addEventListener('click', () => {
      candidates.forEach((c) => {
        if (c.unreadCount > 0) selectedKeys.add(getCandidateKey(c));
      });
      renderList();
    });
    document.getElementById('sf-feed-sel-visible').addEventListener('click', () => {
      getVisibleCandidates().forEach((c) => selectedKeys.add(getCandidateKey(c)));
      renderList();
    });
    document.getElementById('sf-feed-sel-clear').addEventListener('click', () => {
      selectedKeys.clear();
      renderList();
    });

    confirmBtn.addEventListener('click', () => {
      const chosen = candidates.filter((c) => selectedKeys.has(getCandidateKey(c)));
      if (chosen.length === 0) return;
      const added = enrollContactsIntoAttendance(chosen, 'batch-import');
      backdrop.remove();
      showToast(added + ' conversa(s) adicionada(s) à aba Em Atendimento.');
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-feed-close').addEventListener('click', () => backdrop.remove());

    loadCandidates();
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      });
    }
    return new Promise((resolve) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      resolve();
    });
  }

  function getFormattedSignaturePrefix() {
    const raw = String((cachedSignatureConfig && cachedSignatureConfig.text) || '').trim();
    if (!raw) return '';
    const cleaned = raw.replace(/:+\\s*$/, '').trim();
    if (!cleaned) return '';
    const isBold = cachedSignatureConfig.bold !== false;
    return isBold ? '*' + cleaned + ':* ' : cleaned + ': ';
  }

  function stripZeroWidth(str) {
    return String(str || '').replace(/[\\u200B-\\u200D\\uFEFF]/g, '').trim();
  }

  function prependSignatureToComposerIfNeeded(composer) {
    if (!cachedSignatureConfig || !cachedSignatureConfig.enabled) return false;
    const prefix = getFormattedSignaturePrefix();
    if (!prefix || !composer) return false;

    // Guard against double-invocation while Lexical commits an async paste update
    const lastSignedTs = Number(composer.getAttribute('data-sf-signed-ts') || '0');
    if (lastSignedTs && Date.now() - lastSignedTs < 650) {
      return false;
    }

    const currentText = stripZeroWidth(composer.textContent || '');
    if (!currentText) return false;

    const rawClean = String(cachedSignatureConfig.text || '').trim().replace(/:+\\s*$/, '');
    const normCurrent = normalizeText(currentText);
    const normSig = normalizeText(rawClean);
    const trimmedPrefix = prefix.trim();
    if (
      currentText.startsWith(trimmedPrefix) ||
      currentText.startsWith('*' + rawClean + ':*') ||
      currentText.startsWith(rawClean + ':') ||
      (normSig && normCurrent.startsWith(normSig))
    ) {
      return false;
    }

    composer.focus();
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      const firstTextWalker = document.createTreeWalker(composer, NodeFilter.SHOW_TEXT);
      const firstTextNode = firstTextWalker.nextNode();
      if (firstTextNode) {
        range.setStart(firstTextNode, 0);
      } else {
        range.setStart(composer, 0);
      }
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);

      composer.setAttribute('data-sf-signed-ts', String(Date.now()));

      const dt = new DataTransfer();
      dt.setData('text/plain', prefix);
      const pasteEvt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      // Lexical calls preventDefault() on paste and commits asynchronously;
      // ONLY fall back to execCommand if NO editor handler intercepted the paste!
      const notCancelled = composer.dispatchEvent(pasteEvt);
      if (notCancelled) {
        const afterPasteText = stripZeroWidth(composer.textContent || '');
        if (!afterPasteText.startsWith(trimmedPrefix) && (!normSig || !normalizeText(afterPasteText).startsWith(normSig))) {
          document.execCommand('insertText', false, prefix);
        }
      }
      return true;
    } catch {
      composer.removeAttribute('data-sf-signed-ts');
      return false;
    }
  }

  function openSignatureModal() {
    const existing = document.getElementById('sf-signature-modal');
    if (existing) existing.remove();

    const curText = (cachedSignatureConfig && cachedSignatureConfig.text) || '';
    const curBold = cachedSignatureConfig ? cachedSignatureConfig.bold !== false : true;
    const curEnabled = Boolean(cachedSignatureConfig && cachedSignatureConfig.enabled);

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-signature-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-modal-card">
        <h3 class="sf-modal-title">Assinatura Automática</h3>
        <p class="sf-modal-subtitle">Quando ativa, seu nome é inserido automaticamente no início de cada mensagem enviada.</p>
        <div class="sf-field">
          <label for="sf-sig-text">Nome / Assinatura do Atendente</label>
          <input id="sf-sig-text" type="text" value="\${escapeHtml(curText)}" placeholder="Ex.: Willian Sinistros" />
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#334155;margin-bottom:8px;cursor:pointer;">
          <input id="sf-sig-bold" type="checkbox" \${curBold ? 'checked' : ''} />
          <span>Destacar em negrito no WhatsApp (ex.: <strong>*Willian Sinistros:*</strong>)</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#334155;margin-bottom:10px;cursor:pointer;">
          <input id="sf-sig-enabled" type="checkbox" \${curEnabled || !curText ? 'checked' : ''} />
          <span>Manter assinatura ativada ao enviar mensagens</span>
        </label>
        <div class="sf-field">
          <label>Prévia da mensagem</label>
          <div id="sf-sig-preview" class="sf-sig-preview"></div>
        </div>
        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-sig-cancel">Cancelar</button>
          <button type="button" class="sf-btn-confirm" id="sf-sig-save">Salvar Assinatura</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const textInput = document.getElementById('sf-sig-text');
    const boldInput = document.getElementById('sf-sig-bold');
    const enabledInput = document.getElementById('sf-sig-enabled');
    const previewEl = document.getElementById('sf-sig-preview');

    const updatePreview = () => {
      const cleaned = (textInput.value || '').trim().replace(/:+\\s*$/, '');
      if (!cleaned) {
        previewEl.textContent = 'Digite um nome acima para ver a prévia.';
        return;
      }
      if (boldInput.checked) {
        previewEl.innerHTML = '<strong>' + escapeHtml(cleaned) + ':</strong> Olá, tudo bem?';
      } else {
        previewEl.textContent = cleaned + ': Olá, tudo bem?';
      }
    };

    updatePreview();
    textInput.addEventListener('input', updatePreview);
    boldInput.addEventListener('change', updatePreview);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('sf-sig-cancel').addEventListener('click', () => backdrop.remove());
    document.getElementById('sf-sig-save').addEventListener('click', () => {
      const nextText = (textInput.value || '').trim().slice(0, 80);
      const nextCfg = {
        text: nextText,
        bold: Boolean(boldInput.checked),
        enabled: Boolean(enabledInput.checked && nextText),
      };
      cachedSignatureConfig = nextCfg;
      chrome.storage.local.set({ signatureConfig: nextCfg });
      backdrop.remove();
      lastHeaderSignature = '';
      renderHeaderCluster();
      showToast(
        nextCfg.enabled
          ? 'Assinatura ativada: ' + nextCfg.text
          : 'Assinatura salva (desativada).'
      );
    });
  }

  function sanitizeFilenamePart(str) {
    return (
      String(str || 'cliente')
        .normalize('NFD')
        .replace(/[\\u0300-\\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'cliente'
    );
  }

  function scoreDomImageSharpness(img, src, natW, natH) {
    let score = natW * natH;
    if (src.startsWith('blob:')) score += 1000000000;
    else if (src.startsWith('data:image/')) score += Math.min(50000, src.length);
    try {
      const st = window.getComputedStyle(img);
      if (st && st.filter && st.filter.includes('blur')) {
        score -= 500000000;
      }
    } catch {
      // ignore style lookup failure
    }
    return score;
  }

  function collectActiveChatMedia() {
    const mainEl = document.getElementById('main');
    if (!mainEl) return { images: [], docs: [] };

    const images = [];
    const bestByMsgId = new Map();
    const seenSrc = new Set();
    const imgEls = mainEl.querySelectorAll('img');

    imgEls.forEach((img) => {
      if (img.closest('header') || img.closest('footer')) return;
      const src = img.currentSrc || img.getAttribute('src') || '';
      if (!src) return;
      if (!src.startsWith('blob:') && !src.startsWith('data:image/')) return;
      if (src.includes('emoji') || img.classList.contains('emoji')) return;

      const altText = String(img.getAttribute('alt') || '').toLowerCase();
      if (altText.includes('perfil') || altText.includes('profile')) return;

      const rect = img.getBoundingClientRect();
      const natW = img.naturalWidth || rect.width || 0;
      const natH = img.naturalHeight || rect.height || 0;
      if (natW < 48 && natH < 48) return;
      // Skip small circular contact avatars inside quoted/contact cards
      if (rect.width > 0 && rect.width <= 44 && rect.height <= 44) return;

      const msgContainer = img.closest('[data-id]');
      const dataId = msgContainer ? msgContainer.getAttribute('data-id') || '' : '';
      const isFromMe = dataId.startsWith('true_');

      let timeLabel = '';
      if (msgContainer) {
        const preEl = msgContainer.querySelector('[data-pre-plain-text]');
        const pre = preEl ? preEl.getAttribute('data-pre-plain-text') || '' : '';
        const tm = pre.match(/\\[(\\d{1,2}:\\d{2})/);
        if (tm && tm[1]) {
          timeLabel = tm[1];
        } else {
          const spans = msgContainer.querySelectorAll('span');
          for (let i = spans.length - 1; i >= 0; i--) {
            const t = (spans[i].textContent || '').trim();
            if (/^\\d{1,2}:\\d{2}$/.test(t)) {
              timeLabel = t;
              break;
            }
          }
        }
      }

      const sharpnessScore = scoreDomImageSharpness(img, src, natW, natH);
      const isBlobUrl = src.startsWith('blob:');
      let isBlurredStyle = false;
      try {
        const st = window.getComputedStyle(img);
        isBlurredStyle = Boolean(st && st.filter && st.filter.includes('blur'));
      } catch {
        isBlurredStyle = false;
      }
      const isPreviewHd = Boolean(!isBlurredStyle && (isBlobUrl || natW >= 240 || natH >= 240));

      const candidate = {
        id: 'dom-img-' + (dataId || images.length),
        storeMsgId: dataId || '',
        mediaType: 'image',
        src,
        domBlobSrc: isBlobUrl && !isBlurredStyle ? src : '',
        isPreviewHd,
        sharpnessScore,
        timeLabel,
        direction: isFromMe ? 'Enviada' : 'Recebida',
        width: natW,
        height: natH,
        mimetype: 'image/jpeg',
        filename: '',
        timestampSec: 0,
        size: 0,
        source: 'dom',
      };

      if (dataId) {
        const existing = bestByMsgId.get(dataId);
        if (!existing || candidate.sharpnessScore > existing.sharpnessScore) {
          bestByMsgId.set(dataId, candidate);
        }
      } else if (!seenSrc.has(src)) {
        seenSrc.add(src);
        images.push(candidate);
      }
    });

    bestByMsgId.forEach((cand) => {
      if (!seenSrc.has(cand.src)) {
        seenSrc.add(cand.src);
        images.push(cand);
      }
    });

    // Also inspect <video> elements rendered in #main
    const videoEls = mainEl.querySelectorAll('video');
    videoEls.forEach((vid) => {
      if (vid.closest('header') || vid.closest('footer')) return;
      const src = vid.currentSrc || vid.getAttribute('src') || vid.getAttribute('poster') || '';
      if (!src || seenSrc.has(src)) return;
      const msgContainer = vid.closest('[data-id]');
      const dataId = msgContainer ? msgContainer.getAttribute('data-id') || '' : '';
      seenSrc.add(src);
      images.push({
        id: 'dom-vid-' + (dataId || images.length),
        storeMsgId: dataId || '',
        mediaType: 'video',
        src: vid.getAttribute('poster') || '',
        domBlobSrc: '',
        isPreviewHd: Boolean(vid.getAttribute('poster')),
        videoSrc: src,
        timeLabel: '',
        direction: dataId.startsWith('true_') ? 'Enviada' : 'Recebida',
        width: 0,
        height: 0,
        mimetype: 'video/mp4',
        filename: '',
        timestampSec: 0,
        size: 0,
        source: 'dom',
      });
    });

    const docs = [];
    const seenDocNodes = new Set();
    const msgNodes = mainEl.querySelectorAll('[data-id]');
    msgNodes.forEach((node) => {
      const dataId = node.getAttribute('data-id') || '';
      const dlBtn =
        node.querySelector('[data-icon*="download"]')?.closest('button, [role="button"]') ||
        node.querySelector('[data-icon*="doc"]')?.closest('button, [role="button"]') ||
        node.querySelector('[data-testid="media-download"]') ||
        node.querySelector('[aria-label*="Baixar" i]') ||
        node.querySelector('[aria-label*="Download" i]');
      const docTextMatch = (node.innerText || '').match(
        /[^\\n\\r]{2,90}\\.(?:pdf|docx?|xlsx?|csv|xml|zip|rar|txt)/i
      );
      if ((dlBtn || docTextMatch) && !seenDocNodes.has(node)) {
        seenDocNodes.add(node);
        const filename = docTextMatch ? docTextMatch[0].trim() : 'Documento do chat';
        docs.push({
          id: 'dom-doc-' + (dataId || docs.length),
          storeMsgId: dataId || '',
          mediaType: 'document',
          filename,
          mimetype: filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
          timeLabel: '',
          timestampSec: 0,
          size: 0,
          direction: dataId.startsWith('true_') ? 'Enviada' : 'Recebida',
          triggerEl: dlBtn || node.querySelector('[role="button"]') || null,
          source: 'dom',
        });
      }
    });

    return { images, docs };
  }

  const extensionForMime = MZIP.extensionForMime;
  const formatFileSizeShort = MZIP.formatFileSizeShort;
  const sanitizeZipEntryFilename = MZIP.sanitizeZipEntryFilename;
  const buildStoreZipBlob = MZIP.buildStoreZipBlob;
  const triggerBlobDownload = MZIP.triggerBlobDownload;

  async function fetchBlobFromBridgeResponse(storeRes, msgId) {
    if (!storeRes || !storeRes.ok) return null;
    if (storeRes.blobUrl) {
      try {
        const resp = await fetch(storeRes.blobUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob && blob.size > 0) return blob;
        }
      } catch {
        // Fallback to dataUrl below
      }
    }
    if (storeRes.dataUrl) {
      const resp = await fetch(storeRes.dataUrl);
      const blob = await resp.blob();
      if (blob && blob.size > 0) return blob;
    }
    if (msgId && !storeRes.dataUrl) {
      const retryRes = await requestWaStore(
        'DOWNLOAD_MEDIA_MSG',
        { msgId, forceDataUrl: true },
        20000
      );
      if (retryRes && retryRes.ok && retryRes.dataUrl) {
        const resp = await fetch(retryRes.dataUrl);
        const blob = await resp.blob();
        if (blob && blob.size > 0) return blob;
      }
    }
    return null;
  }

  async function fetchMediaItemFullResBlob(item, baseName, indexNum) {
    const timeoutMs = item.mediaType === 'video' ? 28000 : item.mediaType === 'document' ? 22000 : 18000;

    // 1. Always prefer full-resolution decryption via WhatsApp Store bridge
    if (item.storeMsgId) {
      const storeRes = await requestWaStore(
        'DOWNLOAD_MEDIA_MSG',
        { msgId: item.storeMsgId },
        timeoutMs
      );
      if (storeRes && storeRes.ok && storeRes.isFullRes !== false) {
        const blob = await fetchBlobFromBridgeResponse(storeRes, item.storeMsgId);
        if (blob && blob.size > 0) {
          const mime = storeRes.mimetype || blob.type || item.mimetype;
          const ext = extensionForMime(mime, storeRes.filename || item.filename);
          const rawFilename =
            (storeRes.filename && storeRes.filename.includes('.') && storeRes.filename) ||
            (item.filename && item.filename.includes('.') && item.filename) ||
            baseName + '_' + String(indexNum).padStart(3, '0') + '.' + ext;
          return {
            blob,
            filename: sanitizeZipEntryFilename(rawFilename, ext),
            mimetype: mime,
            isFullRes: true,
          };
        }
      }
    }

    // 2. Fallback to verified sharp DOM blob: URL (NEVER silently save a 32x32 blurred micro-thumbnail!)
    if (item.mediaType === 'video' && item.videoSrc) {
      const resp = await fetch(item.videoSrc);
      const blob = await resp.blob();
      if (blob && blob.size > 0) {
        const ext = extensionForMime(blob.type || item.mimetype, item.filename);
        return {
          blob,
          filename: sanitizeZipEntryFilename(baseName + '_' + String(indexNum).padStart(3, '0') + '.' + ext, ext),
          mimetype: blob.type || item.mimetype,
          isFullRes: true,
        };
      }
    }

    if (item.mediaType === 'image') {
      const sharpUrl =
        (item.domBlobSrc && item.domBlobSrc.startsWith('blob:') && item.domBlobSrc) ||
        (item.isPreviewHd && item.src ? item.src : '');
      if (sharpUrl) {
        const resp = await fetch(sharpUrl);
        const blob = await resp.blob();
        if (blob && blob.size > 2048) {
          const ext = extensionForMime(blob.type || item.mimetype, item.filename);
          return {
            blob,
            filename: sanitizeZipEntryFilename(baseName + '_' + String(indexNum).padStart(3, '0') + '.' + ext, ext),
            mimetype: blob.type || item.mimetype,
            isFullRes: true,
          };
        }
      }
    }

    throw new Error('Arquivo original indisponível ou expirado no servidor do WhatsApp.');
  }

  function mergeStoreAndDomMedia(domData, storeItems) {
    const mergedImages = [];
    const seenMsgIds = new Set();
    const domByMsgId = new Map();

    (domData.images || []).forEach((d) => {
      if (d.storeMsgId) {
        const existing = domByMsgId.get(d.storeMsgId);
        if (!existing || (d.sharpnessScore || 0) > (existing.sharpnessScore || 0)) {
          domByMsgId.set(d.storeMsgId, d);
        }
      }
    });

    // Add all Store images & videos first (includes off-screen & full history loaded in chat.msgs)
    (storeItems || []).forEach((s) => {
      if (!s || (s.type !== 'image' && s.type !== 'video')) return;
      const domMatch = s.msgId ? domByMsgId.get(s.msgId) : null;
      if (s.msgId) seenMsgIds.add(s.msgId);

      // Always pick the SHARPEST preview: Store decrypted HD blob > crisp DOM blob > DOM preview > Store thumb
      let bestSrc = '';
      let isPreviewHd = false;
      if (s.type === 'image') {
        if (s.isPreviewHd && s.thumbnailDataUrl) {
          bestSrc = s.thumbnailDataUrl;
          isPreviewHd = true;
        } else if (domMatch && domMatch.isPreviewHd && domMatch.src) {
          bestSrc = domMatch.src;
          isPreviewHd = true;
        } else if (domMatch && domMatch.src) {
          bestSrc = domMatch.src;
          isPreviewHd = false;
        } else {
          bestSrc = s.thumbnailDataUrl || '';
          isPreviewHd = Boolean(s.isPreviewHd);
        }
      } else {
        bestSrc = (domMatch && domMatch.src) || s.thumbnailDataUrl || '';
        isPreviewHd = Boolean(bestSrc);
      }

      mergedImages.push({
        id: 'store-' + (s.msgId || mergedImages.length),
        storeMsgId: s.msgId || '',
        mediaType: s.type,
        src: bestSrc,
        domBlobSrc: (domMatch && domMatch.domBlobSrc) || '',
        isPreviewHd,
        videoSrc: (domMatch && domMatch.videoSrc) || '',
        timeLabel: formatShortTimeFromSec(s.timestampSec) || (domMatch && domMatch.timeLabel) || '',
        timestampSec: Number(s.timestampSec || 0),
        size: Number(s.size || 0),
        direction: s.isFromMe ? 'Enviada' : 'Recebida',
        mimetype: s.mimetype || (s.type === 'video' ? 'video/mp4' : 'image/jpeg'),
        filename: s.filename || '',
        caption: s.caption || '',
        source: domMatch ? 'store+dom' : 'store',
      });
    });

    // Append any DOM-only images/videos not matched by Store msgId
    (domData.images || []).forEach((d) => {
      if (d.storeMsgId && seenMsgIds.has(d.storeMsgId)) return;
      mergedImages.push(d);
    });

    // Sort newest first in the grid for fast visual scanning
    mergedImages.sort((a, b) => (b.timestampSec || 0) - (a.timestampSec || 0));

    // Merge documents (Store + DOM)
    const mergedDocs = [];
    const seenDocIds = new Set();
    const domDocByMsgId = new Map();
    (domData.docs || []).forEach((dd) => {
      if (dd.storeMsgId) domDocByMsgId.set(dd.storeMsgId, dd);
    });

    (storeItems || []).forEach((s) => {
      if (!s || s.type !== 'document') return;
      const domMatch = s.msgId ? domDocByMsgId.get(s.msgId) : null;
      if (s.msgId) seenDocIds.add(s.msgId);
      const ext = extensionForMime(s.mimetype, s.filename || (domMatch && domMatch.filename));
      mergedDocs.push({
        id: 'store-doc-' + (s.msgId || mergedDocs.length),
        storeMsgId: s.msgId || '',
        mediaType: 'document',
        filename: s.filename || (domMatch && domMatch.filename) || 'documento.' + ext,
        mimetype: s.mimetype || 'application/octet-stream',
        timeLabel: formatShortTimeFromSec(s.timestampSec),
        timestampSec: Number(s.timestampSec || 0),
        size: Number(s.size || 0),
        direction: s.isFromMe ? 'Enviada' : 'Recebida',
        triggerEl: (domMatch && domMatch.triggerEl) || null,
        source: domMatch ? 'store+dom' : 'store',
      });
    });

    (domData.docs || []).forEach((dd) => {
      if (dd.storeMsgId && seenDocIds.has(dd.storeMsgId)) return;
      mergedDocs.push(dd);
    });

    mergedDocs.sort((a, b) => (b.timestampSec || 0) - (a.timestampSec || 0));

    return { images: mergedImages, docs: mergedDocs };
  }

  function scrollMainChatUpSlightly() {
    const mainEl = document.getElementById('main');
    if (!mainEl) return false;
    const scrollers = mainEl.querySelectorAll('div');
    let best = null;
    for (let i = 0; i < scrollers.length; i++) {
      const el = scrollers[i];
      if (el.scrollHeight > el.clientHeight + 120 && el.clientHeight > 220) {
        best = el;
        break;
      }
    }
    if (!best) return false;
    best.scrollTop = Math.max(0, best.scrollTop - Math.max(900, best.clientHeight * 2));
    return true;
  }

  function openMediaDownloaderModal(contact) {
    const existing = document.getElementById('sf-media-modal');
    if (existing) existing.remove();

    const contactName = (contact && (contact.nome || contact.telefone)) || 'Conversa';
    const safePrefix = sanitizeFilenamePart(contactName);
    let mediaData = collectActiveChatMedia();
    let totalStoreMsgs = 0;
    let hasMoreEarlier = true;
    let activeTypeFilter = 'all';
    let modalClosed = false;
    let activeBatch = null;
    const hdHydrateAttempted = new Set();
    let hdHydrateRunning = false;

    const getAllUnifiedItems = () => [...mediaData.images, ...mediaData.docs];
    const selectedIds = new Set(getAllUnifiedItems().map((i) => i.id));

    const backdrop = document.createElement('div');
    backdrop.id = 'sf-media-modal';
    backdrop.className = 'sf-modal-backdrop';
    backdrop.innerHTML = \`
      <div class="sf-media-modal-card">
        <h3 class="sf-modal-title">Baixar Mídias e Arquivos — \${escapeHtml(contactName)}</h3>
        <p class="sf-modal-subtitle" id="sf-media-sub">Lendo fotos, vídeos e PDFs da conversa em HD...</p>
        <div class="sf-media-all-bar">
          <span class="sf-media-all-label">Histórico completo (fotos, vídeos e PDFs):</span>
          <div class="sf-media-all-actions">
            <button type="button" class="sf-media-btn-zip" id="sf-media-all-zip">Baixar tudo (.zip)</button>
            <button type="button" class="sf-media-btn-loose" id="sf-media-all-loose">Baixar tudo (soltos)</button>
          </div>
        </div>
        <div class="sf-media-progress" id="sf-media-progress">
          <div class="sf-media-progress-row">
            <span id="sf-media-progress-text">Preparando...</span>
            <button type="button" class="sf-media-cancel-btn" id="sf-media-cancel-btn">Cancelar</button>
          </div>
          <div class="sf-media-progress-track">
            <div class="sf-media-progress-fill" id="sf-media-progress-fill"></div>
          </div>
        </div>
        <div class="sf-media-tabs" id="sf-media-tabs"></div>
        <div class="sf-media-toolbar">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="sf-crm-btn" id="sf-media-select-all">Selecionar todos</button>
            <button type="button" class="sf-crm-btn" id="sf-media-clear-all">Desmarcar</button>
            <button type="button" class="sf-crm-btn is-add-attendance" id="sf-media-load-older">Carregar mais antigas</button>
            <button type="button" class="sf-crm-btn" id="sf-media-refresh">Recarregar</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="sf-crm-btn" id="sf-media-selected-zip">Selecionados (.zip)</button>
            <button type="button" class="sf-btn-confirm" id="sf-media-download-btn">Baixar selecionados</button>
          </div>
        </div>
        <div class="sf-media-scroll" id="sf-media-scroll"></div>
        <div class="sf-actions">
          <button type="button" class="sf-btn-cancel" id="sf-media-close">Fechar</button>
        </div>
      </div>
    \`;

    document.body.appendChild(backdrop);

    const subEl = document.getElementById('sf-media-sub');
    const tabsEl = document.getElementById('sf-media-tabs');
    const scrollEl = document.getElementById('sf-media-scroll');
    const dlBtn = document.getElementById('sf-media-download-btn');
    const selZipBtn = document.getElementById('sf-media-selected-zip');
    const allZipBtn = document.getElementById('sf-media-all-zip');
    const allLooseBtn = document.getElementById('sf-media-all-loose');
    const olderBtn = document.getElementById('sf-media-load-older');
    const refreshBtn = document.getElementById('sf-media-refresh');
    const progressEl = document.getElementById('sf-media-progress');
    const progressTextEl = document.getElementById('sf-media-progress-text');
    const progressFillEl = document.getElementById('sf-media-progress-fill');
    const cancelBtn = document.getElementById('sf-media-cancel-btn');

    const closeModal = () => {
      modalClosed = true;
      if (activeBatch) activeBatch.cancelled = true;
      backdrop.remove();
      // Immediately revoke preview HD Blob URLs inside wa-page-bridge.js to free RAM
      requestWaStore('REVOKE_MEDIA_BLOBS', {}, 1500);
    };

    const setProgress = (visible, text, percent) => {
      if (!progressEl) return;
      progressEl.classList.toggle('is-visible', Boolean(visible));
      if (text !== undefined && progressTextEl) progressTextEl.textContent = text;
      if (percent !== undefined && progressFillEl) {
        const clamped = Math.max(0, Math.min(100, Math.round(percent)));
        progressFillEl.style.width = clamped + '%';
      }
    };

    const setBusyUi = (busy) => {
      const dis = Boolean(busy);
      if (allZipBtn) allZipBtn.disabled = dis;
      if (allLooseBtn) allLooseBtn.disabled = dis;
      if (olderBtn) olderBtn.disabled = dis;
      if (refreshBtn) refreshBtn.disabled = dis;
      if (dlBtn) dlBtn.disabled = dis || selectedIds.size === 0;
      if (selZipBtn) selZipBtn.disabled = dis || selectedIds.size === 0;
    };

    const updateDownloadBtn = () => {
      const count = selectedIds.size;
      dlBtn.textContent = 'Baixar selecionados (' + count + ')';
      selZipBtn.textContent = 'Selecionados (.zip · ' + count + ')';
      const busy = Boolean(activeBatch);
      dlBtn.disabled = busy || count === 0;
      selZipBtn.disabled = busy || count === 0;
      dlBtn.style.opacity = count === 0 ? '0.55' : '1';
      selZipBtn.style.opacity = count === 0 ? '0.55' : '1';
    };

    // Progressive background HD preview hydration (upgrades blurry 32x32 WhatsApp thumbs to crisp HD in-place)
    const runProgressiveHdHydration = async () => {
      if (hdHydrateRunning || modalClosed) return;
      hdHydrateRunning = true;
      try {
        while (!modalClosed) {
          if (activeBatch) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          if (isWhatsAppAudioBusy()) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          const pending = mediaData.images
            .filter(
              (it) =>
                it.mediaType === 'image' &&
                it.storeMsgId &&
                !it.isPreviewHd &&
                !hdHydrateAttempted.has(it.id)
            )
            .slice(0, 2);
          if (pending.length === 0) break;

          await Promise.all(
            pending.map(async (item) => {
              hdHydrateAttempted.add(item.id);
              try {
                const res = await requestWaStore(
                  'DOWNLOAD_MEDIA_MSG',
                  { msgId: item.storeMsgId, previewOnly: true },
                  12000
                );
                if (modalClosed) return;
                if (res && res.ok && res.isFullRes !== false && (res.blobUrl || res.dataUrl)) {
                  item.src = res.blobUrl || res.dataUrl;
                  item.isPreviewHd = true;
                  const tileEl = scrollEl.querySelector('[data-sf-tile-id="' + CSS.escape(item.id) + '"]');
                  if (tileEl) {
                    const existingImg = tileEl.querySelector('img');
                    if (existingImg) {
                      existingImg.src = item.src;
                    } else {
                      const ph = tileEl.querySelector('.sf-media-placeholder');
                      if (ph) {
                        const imgEl = document.createElement('img');
                        imgEl.src = item.src;
                        imgEl.alt = 'Foto HD';
                        ph.replaceWith(imgEl);
                      }
                    }
                    const badge = tileEl.querySelector('.sf-media-badge');
                    if (badge) {
                      badge.className = 'sf-media-badge is-hd';
                      badge.textContent = 'HD';
                    }
                  }
                }
              } catch {
                // Keep existing preview if expired on server
              }
            })
          );
          await new Promise((r) => setTimeout(r, 120));
        }
      } finally {
        hdHydrateRunning = false;
      }
    };

    const renderMediaTabs = (photosCount, videosCount, docsCount) => {
      const totalCount = photosCount + videosCount + docsCount;
      const defs = [
        { key: 'all', label: 'Todos (' + totalCount + ')' },
        { key: 'image', label: 'Fotos (' + photosCount + ')' },
        { key: 'video', label: 'Vídeos (' + videosCount + ')' },
        { key: 'document', label: 'PDFs / Docs (' + docsCount + ')' },
      ];
      tabsEl.innerHTML = '';
      defs.forEach((def) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sf-media-tab' + (activeTypeFilter === def.key ? ' is-active' : '');
        b.textContent = def.label;
        b.addEventListener('click', () => {
          activeTypeFilter = def.key;
          renderMediaGrid();
        });
        tabsEl.appendChild(b);
      });
    };

    const renderMediaGrid = () => {
      const photosCount = mediaData.images.filter((i) => i.mediaType !== 'video').length;
      const videosCount = mediaData.images.filter((i) => i.mediaType === 'video').length;
      const docsCount = mediaData.docs.length;
      renderMediaTabs(photosCount, videosCount, docsCount);

      subEl.textContent =
        photosCount +
        ' foto(s), ' +
        videosCount +
        ' vídeo(s) e ' +
        docsCount +
        ' documento(s)/PDF(s)' +
        (totalStoreMsgs > 0 ? ' (' + totalStoreMsgs + ' msgs no histórico carregado)' : '') +
        '.';

      if (olderBtn) {
        olderBtn.style.display = hasMoreEarlier ? '' : 'none';
      }

      scrollEl.innerHTML = '';

      const visibleVisuals = mediaData.images.filter((it) => {
        if (activeTypeFilter === 'all') return true;
        if (activeTypeFilter === 'image') return it.mediaType !== 'video';
        if (activeTypeFilter === 'video') return it.mediaType === 'video';
        return false;
      });
      const visibleDocs =
        activeTypeFilter === 'all' || activeTypeFilter === 'document' ? mediaData.docs : [];

      if (visibleVisuals.length === 0 && visibleDocs.length === 0) {
        scrollEl.innerHTML =
          '<div class="sf-crm-empty">Nenhum arquivo encontrado neste filtro ainda.<br/>Clique em <strong>Baixar tudo (.zip)</strong> ou <strong>Carregar mais antigas</strong> para puxar o histórico da conversa.</div>';
        updateDownloadBtn();
        return;
      }

      if (visibleVisuals.length > 0) {
        const grid = document.createElement('div');
        grid.className = 'sf-media-grid';

        visibleVisuals.forEach((imgItem, idx) => {
          const isChecked = selectedIds.has(imgItem.id);
          const isVideo = imgItem.mediaType === 'video';
          const tile = document.createElement('div');
          tile.className = 'sf-media-tile' + (isChecked ? ' is-checked' : '');
          tile.setAttribute('data-sf-tile-id', imgItem.id);

          const previewHtml = imgItem.src
            ? '<img src="' + escapeHtml(imgItem.src) + '" alt="Mídia ' + (idx + 1) + '" />'
            : '<div class="sf-media-placeholder">' +
              (isVideo ? '🎥 Vídeo' : '🖼️ Foto') +
              '<span style="font-size:10px;font-weight:500;">Carregando HD...</span></div>';
          const badgeHtml = isVideo
            ? '<span class="sf-media-badge is-video">VÍDEO</span>'
            : imgItem.isPreviewHd
              ? '<span class="sf-media-badge is-hd">HD</span>'
              : imgItem.storeMsgId
                ? '<span class="sf-media-badge is-loading">HD...</span>'
                : '';
          tile.innerHTML =
            '<input type="checkbox" class="sf-media-check" ' +
            (isChecked ? 'checked' : '') +
            ' />' +
            badgeHtml +
            previewHtml +
            '<div class="sf-media-cap">' +
            escapeHtml(
              imgItem.direction +
                (imgItem.timeLabel ? ' · ' + imgItem.timeLabel : '') +
                (imgItem.size ? ' · ' + formatFileSizeShort(imgItem.size) : '')
            ) +
            '</div>';

          const cb = tile.querySelector('input');
          const toggleTile = (checked) => {
            if (checked) selectedIds.add(imgItem.id);
            else selectedIds.delete(imgItem.id);
            cb.checked = checked;
            tile.classList.toggle('is-checked', checked);
            updateDownloadBtn();
          };

          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleTile(cb.checked);
          });
          tile.addEventListener('click', () => {
            toggleTile(!selectedIds.has(imgItem.id));
          });

          grid.appendChild(tile);
        });
        scrollEl.appendChild(grid);
      }

      if (visibleDocs.length > 0) {
        const docList = document.createElement('div');
        docList.className = 'sf-doc-list';
        docList.innerHTML =
          '<div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:2px;">Documentos / PDFs na conversa (' +
          visibleDocs.length +
          ')</div>';

        visibleDocs.forEach((doc) => {
          const isChecked = selectedIds.has(doc.id);
          const extLabel = extensionForMime(doc.mimetype, doc.filename).toUpperCase().slice(0, 5);
          const isPdf = extLabel === 'PDF';
          const row = document.createElement('div');
          row.className = 'sf-doc-row' + (isChecked ? ' is-checked' : '');
          row.innerHTML =
            '<div class="sf-doc-left">' +
            '<input type="checkbox" class="sf-doc-check" ' +
            (isChecked ? 'checked' : '') +
            ' />' +
            '<span class="sf-doc-ext' +
            (isPdf ? ' is-pdf' : '') +
            '">' +
            escapeHtml(extLabel) +
            '</span>' +
            '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:#0f172a;font-size:12px;">' +
            escapeHtml(
              doc.filename +
                (doc.timeLabel ? ' · ' + doc.timeLabel : '') +
                (doc.size ? ' · ' + formatFileSizeShort(doc.size) : '')
            ) +
            '</span>' +
            '</div>' +
            '<button type="button" class="sf-crm-btn" data-doc-dl="1">Baixar</button>';

          const cb = row.querySelector('.sf-doc-check');
          const toggleDoc = (checked) => {
            if (checked) selectedIds.add(doc.id);
            else selectedIds.delete(doc.id);
            cb.checked = checked;
            row.classList.toggle('is-checked', checked);
            updateDownloadBtn();
          };
          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDoc(cb.checked);
          });
          row.addEventListener('click', (e) => {
            if (e.target && e.target.closest('[data-doc-dl]')) return;
            toggleDoc(!selectedIds.has(doc.id));
          });

          const rowDlBtn = row.querySelector('[data-doc-dl]');
          rowDlBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            rowDlBtn.disabled = true;
            rowDlBtn.textContent = 'Baixando...';
            try {
              const fetched = await fetchMediaItemFullResBlob(doc, safePrefix, 1);
              await triggerBlobDownload(fetched.blob, fetched.filename);
              showToast('Documento baixado: ' + fetched.filename);
            } catch {
              if (doc.triggerEl) {
                doc.triggerEl.click();
                showToast('Download iniciado: ' + doc.filename);
              } else {
                showToast('Não foi possível baixar automaticamente. Clique no documento no chat.');
              }
            } finally {
              rowDlBtn.disabled = false;
              rowDlBtn.textContent = 'Baixar';
            }
          });
          docList.appendChild(row);
        });
        scrollEl.appendChild(docList);
      }

      updateDownloadBtn();
      runProgressiveHdHydration();
    };

    const mergeFreshStoreResponse = (res, autoSelectNew) => {
      const domFresh = collectActiveChatMedia();
      if (res && res.ok && Array.isArray(res.items)) {
        totalStoreMsgs = Number(res.totalMsgs || 0);
        hasMoreEarlier = res.hasMoreEarlier !== false;
        const prevIds = new Set(getAllUnifiedItems().map((i) => i.id));
        const prevHdMap = new Map();
        mediaData.images.forEach((it) => {
          if (it.isPreviewHd && it.src) prevHdMap.set(it.id, it.src);
        });
        mediaData = mergeStoreAndDomMedia(domFresh, res.items);
        // Preserve already-hydrated HD previews across reloads
        mediaData.images.forEach((it) => {
          if (!it.isPreviewHd && prevHdMap.has(it.id)) {
            it.src = prevHdMap.get(it.id);
            it.isPreviewHd = true;
          }
        });
        if (autoSelectNew) {
          getAllUnifiedItems().forEach((item) => {
            if (!prevIds.has(item.id)) selectedIds.add(item.id);
          });
        }
      } else {
        mediaData = domFresh;
        if (autoSelectNew) {
          getAllUnifiedItems().forEach((item) => selectedIds.add(item.id));
        }
      }
    };

    const loadAllMediaFromStoreAndDom = async (loadEarlier) => {
      if (loadEarlier && olderBtn) {
        olderBtn.disabled = true;
        olderBtn.textContent = 'Carregando...';
      }
      const res = await requestWaStore(
        'GET_CHAT_MEDIA',
        { loadEarlier: Boolean(loadEarlier), passes: loadEarlier ? 3 : 1 },
        loadEarlier ? 9500 : 4500
      );
      if (loadEarlier && (!res || !res.ok || !res.loadedEarlierCount)) {
        scrollMainChatUpSlightly();
        await new Promise((r) => setTimeout(r, 700));
      }
      mergeFreshStoreResponse(res, true);
      if (olderBtn) {
        olderBtn.disabled = false;
        olderBtn.textContent = 'Carregar mais antigas';
      }
      renderMediaGrid();
    };

    const loadEntireChatHistory = async (batchToken) => {
      let staleRounds = 0;
      let prevTotal = totalStoreMsgs;
      const MAX_ROUNDS = 28;

      for (let round = 1; round <= MAX_ROUNDS; round++) {
        if (modalClosed || batchToken.cancelled) break;
        while (isWhatsAppAudioBusy() && !modalClosed && !batchToken.cancelled) {
          await new Promise((r) => setTimeout(r, 400));
        }
        if (modalClosed || batchToken.cancelled) break;

        const foundNow = getAllUnifiedItems().length;
        setProgress(
          true,
          'Carregando histórico completo... (' + totalStoreMsgs + ' msgs · ' + foundNow + ' arquivos)',
          Math.min(35, Math.round((round / 10) * 35))
        );

        const res = await requestWaStore(
          'GET_CHAT_MEDIA',
          { loadEarlier: true, passes: 3 },
          10000
        );
        if (modalClosed || batchToken.cancelled) break;

        mergeFreshStoreResponse(res, true);
        if (!res || !res.ok) break;

        const grew = totalStoreMsgs > prevTotal || Number(res.loadedEarlierCount || 0) > 0;
        prevTotal = totalStoreMsgs;

        if (res.hasMoreEarlier === false) {
          break;
        }
        if (!grew) {
          staleRounds++;
          if (staleRounds === 1) {
            scrollMainChatUpSlightly();
            await new Promise((r) => setTimeout(r, 650));
          } else {
            break;
          }
        } else {
          staleRounds = 0;
        }
      }

      if (!modalClosed) {
        renderMediaGrid();
      }
    };

    const runBatchDownload = async (mode, loadFullHistoryFirst, onlySelected) => {
      if (activeBatch) return;
      const batchToken = { cancelled: false };
      activeBatch = batchToken;
      setBusyUi(true);

      try {
        if (loadFullHistoryFirst) {
          await loadEntireChatHistory(batchToken);
          if (modalClosed || batchToken.cancelled) {
            setProgress(false);
            showToast('Operação cancelada.');
            return;
          }
        }

        const pool = getAllUnifiedItems();
        const chosen = onlySelected ? pool.filter((i) => selectedIds.has(i.id)) : pool;
        if (chosen.length === 0) {
          setProgress(false);
          showToast('Nenhuma foto, vídeo ou documento encontrado para baixar.');
          return;
        }

        // Chronological order (oldest -> newest) for clean sequential numbering
        const ordered = chosen.slice().sort((a, b) => (a.timestampSec || 0) - (b.timestampSec || 0));

        let done = 0;
        let failed = 0;
        const zipEntries = [];
        const usedZipPaths = new Set();

        for (let i = 0; i < ordered.length; i++) {
          if (modalClosed || batchToken.cancelled) break;
          while (isWhatsAppAudioBusy() && !modalClosed && !batchToken.cancelled) {
            await new Promise((r) => setTimeout(r, 400));
          }
          if (modalClosed || batchToken.cancelled) break;

          const item = ordered[i];
          const pct = (loadFullHistoryFirst ? 35 : 0) + ((i + 1) / ordered.length) * (loadFullHistoryFirst ? 60 : 95);
          setProgress(
            true,
            (mode === 'zip' ? 'Coletando em HD ' : 'Baixando em HD ') +
              (i + 1) +
              '/' +
              ordered.length +
              '...',
            pct
          );

          try {
            const fetched = await fetchMediaItemFullResBlob(item, safePrefix, i + 1);
            if (mode === 'zip') {
              const folder =
                item.mediaType === 'video'
                  ? 'videos'
                  : item.mediaType === 'document'
                    ? 'documentos'
                    : 'fotos';
              let candidatePath = folder + '/' + fetched.filename;
              if (usedZipPaths.has(candidatePath.toLowerCase())) {
                const dotIdx = fetched.filename.lastIndexOf('.');
                const stem = dotIdx > 0 ? fetched.filename.slice(0, dotIdx) : fetched.filename;
                const ext = dotIdx > 0 ? fetched.filename.slice(dotIdx) : '';
                let dup = 2;
                while (usedZipPaths.has((folder + '/' + stem + '_' + dup + ext).toLowerCase())) {
                  dup++;
                }
                candidatePath = folder + '/' + stem + '_' + dup + ext;
              }
              usedZipPaths.add(candidatePath.toLowerCase());
              const ab = await fetched.blob.arrayBuffer();
              zipEntries.push({
                path: candidatePath,
                bytes: new Uint8Array(ab),
                date: item.timestampSec > 0 ? new Date(item.timestampSec * 1000) : new Date(),
              });
              done++;
            } else {
              await triggerBlobDownload(fetched.blob, fetched.filename);
              done++;
              await new Promise((r) => setTimeout(r, 240));
            }
          } catch {
            // For loose downloads, try native WhatsApp document trigger as last resort
            if (mode === 'loose' && item.mediaType === 'document' && item.triggerEl) {
              try {
                item.triggerEl.click();
                done++;
                await new Promise((r) => setTimeout(r, 320));
                continue;
              } catch {
                // fall through
              }
            }
            failed++;
          }
        }

        if (modalClosed || batchToken.cancelled) {
          setProgress(false);
          showToast('Download interrompido (' + done + ' concluído(s)).');
          return;
        }

        if (mode === 'zip') {
          if (zipEntries.length === 0) {
            setProgress(false);
            showToast('Não foi possível baixar os arquivos originais (podem ter expirado no WhatsApp).');
            return;
          }
          setProgress(true, 'Empacotando ' + zipEntries.length + ' arquivo(s) em .zip...', 98);
          await new Promise((r) => setTimeout(r, 40));
          const zipBlob = buildStoreZipBlob(zipEntries);
          const todayTag = new Date().toISOString().slice(0, 10);
          const zipName = 'SinistroFlow_' + safePrefix + '_' + todayTag + '.zip';
          await triggerBlobDownload(zipBlob, zipName);
          setProgress(true, 'Concluído! ' + zipName, 100);
          setTimeout(() => setProgress(false), 1800);
          showToast(
            zipEntries.length +
              ' arquivo(s) em HD empacotado(s) em ' +
              zipName +
              (failed > 0 ? ' (' + failed + ' expirado(s) no servidor).' : '.')
          );
        } else {
          setProgress(true, 'Concluído! ' + done + ' arquivo(s) baixado(s).', 100);
          setTimeout(() => setProgress(false), 1600);
          showToast(
            done +
              ' arquivo(s) baixado(s) em HD de "' +
              contactName +
              '"' +
              (failed > 0 ? ' (' + failed + ' expirado(s) no servidor).' : '.')
          );
        }
      } finally {
        activeBatch = null;
        setBusyUi(false);
        updateDownloadBtn();
      }
    };

    renderMediaGrid();
    loadAllMediaFromStoreAndDom(false);

    document.getElementById('sf-media-select-all').addEventListener('click', () => {
      getAllUnifiedItems().forEach((i) => selectedIds.add(i.id));
      renderMediaGrid();
    });
    document.getElementById('sf-media-clear-all').addEventListener('click', () => {
      selectedIds.clear();
      renderMediaGrid();
    });
    olderBtn.addEventListener('click', () => {
      loadAllMediaFromStoreAndDom(true);
    });
    refreshBtn.addEventListener('click', () => {
      loadAllMediaFromStoreAndDom(false);
    });
    cancelBtn.addEventListener('click', () => {
      if (activeBatch) {
        activeBatch.cancelled = true;
        setProgress(true, 'Cancelando...', 0);
      }
    });

    allZipBtn.addEventListener('click', () => runBatchDownload('zip', true, false));
    allLooseBtn.addEventListener('click', () => runBatchDownload('loose', true, false));
    selZipBtn.addEventListener('click', () => runBatchDownload('zip', false, true));
    dlBtn.addEventListener('click', () => runBatchDownload('loose', false, true));

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.getElementById('sf-media-close').addEventListener('click', closeModal);
  }

  function itemMatchesActiveFilter(item, filterKey) {
    if (filterKey === 'all') return true;
    if (filterKey === 'active') {
      return item.claims.length > 0 || Boolean(item.manualAtt);
    }
    if (filterKey === 'waiting_client') {
      return Boolean(item.isWaitingClient);
    }
    if (filterKey === 'unread') {
      return (item.claims.length > 0 || Boolean(item.manualAtt)) && item.unreadCount > 0;
    }
    if (filterKey === 'docs') {
      return item.claims.some((c) => Array.isArray(c.pendingDocs) && c.pendingDocs.length > 0);
    }
    if (filterKey === 'sla') {
      return item.claims.some((c) => c.slaSeverity === 'overdue' || c.slaSeverity === 'warning');
    }
    if (filterKey.startsWith('rt:')) {
      const targetBucket = Number(filterKey.slice(3));
      return (
        (item.claims.length > 0 || Boolean(item.manualAtt)) &&
        item.responseBucket === targetBucket
      );
    }
    if (filterKey.startsWith('label:')) {
      const targetId = filterKey.slice(6);
      return item.labels.some((l) => l.id === targetId);
    }
    return false;
  }

  function renderFilterBar() {
    const paneSide = document.getElementById('pane-side');
    if (!paneSide || !paneSide.parentElement) return;

    if (!lastFilterBarSignature && Date.now() - unifiedContactsCacheTs > 20) {
      invalidateUnifiedCache();
    }
    const unified = getUnifiedTrackedContactsCached();
    const attendanceCount = unified.filter((i) => itemMatchesActiveFilter(i, 'active')).length;
    const waitingClientCount = unified.filter((i) => itemMatchesActiveFilter(i, 'waiting_client')).length;
    const unreadCount = unified.filter((i) => itemMatchesActiveFilter(i, 'unread')).length;
    const waitingDocsCount = unified.filter((i) => itemMatchesActiveFilter(i, 'docs')).length;
    const slaAlertCount = unified.filter((i) => itemMatchesActiveFilter(i, 'sla')).length;
    const ignoredCount = Object.keys(cachedIgnoredContactsMap || {}).length;
    const pendingFeedUnread = countPendingUnreadFeedChats();
    const rtBands = getResponseTimeBands(cachedRtThresholds);
    const rtCounts = rtBands.map((b) =>
      unified.filter((i) => itemMatchesActiveFilter(i, b.key)).length
    );
    const labelCounts = cachedLabels.map((lbl) =>
      unified.filter((i) => itemMatchesActiveFilter(i, 'label:' + lbl.id)).length
    );
    const minuteBucket = Math.floor(Date.now() / 60000);
    const rtCfg = normalizeRtThresholds(cachedRtThresholds);

    const structSig =
      rtCfg.t1 +
      ':' +
      rtCfg.t2 +
      ':' +
      rtCfg.t3 +
      '|' +
      (ignoredCount > 0 ? 'IG1' : 'IG0') +
      '|' +
      cachedLabels.map((l) => l.id + ':' + l.name + ':' + l.color).join(',');

    const barSig =
      activeFilter +
      '|' +
      minuteBucket +
      '|' +
      structSig +
      '|' +
      rtCounts.join(',') +
      '|' +
      attendanceCount +
      '|' +
      waitingClientCount +
      '|' +
      unreadCount +
      '|' +
      waitingDocsCount +
      '|' +
      slaAlertCount +
      '|' +
      ignoredCount +
      '|' +
      pendingFeedUnread +
      '|' +
      (cachedAutoFeedUnread ? 'AF1' : 'AF0') +
      '|' +
      labelCounts.join(',');

    let bar = document.getElementById(FILTER_BAR_ID);
    if (bar && barSig === lastFilterBarSignature) {
      return;
    }
    lastFilterBarSignature = barSig;

    if (!bar) {
      bar = document.createElement('div');
      bar.id = FILTER_BAR_ID;
      paneSide.parentElement.insertBefore(bar, paneSide);
      lastFilterBarStructSignature = '';
    }

    const countsByKey = {
      active: { count: attendanceCount, alert: false, hideZero: false },
      waiting_client: { count: waitingClientCount, alert: false, hideZero: false },
      unread: { count: unreadCount, alert: unreadCount > 0, hideZero: false },
      docs: { count: waitingDocsCount, alert: false, hideZero: false },
      sla: { count: slaAlertCount, alert: slaAlertCount > 0, hideZero: false },
    };
    rtBands.forEach((band, idx) => {
      countsByKey[band.key] = {
        count: rtCounts[idx],
        alert: band.alert && rtCounts[idx] > 0,
        hideZero: false,
      };
    });
    cachedLabels.forEach((lbl, idx) => {
      countsByKey['label:' + lbl.id] = {
        count: labelCounts[idx],
        alert: false,
        hideZero: true,
      };
    });

    // Fast in-place patch when button structure hasn't changed (zero DOM teardown/flicker)
    if (bar.childElementCount > 0 && structSig === lastFilterBarStructSignature) {
      const filterBtns = bar.querySelectorAll('button[data-sf-filter-key]');
      filterBtns.forEach((btn) => {
        const fKey = btn.getAttribute('data-sf-filter-key') || '';
        btn.classList.toggle('is-active', activeFilter === fKey);
        const info = countsByKey[fKey];
        if (!info) return;
        let badge = btn.querySelector('.sf-filter-count');
        if (info.hideZero && info.count <= 0) {
          if (badge) badge.style.display = 'none';
        } else {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'sf-filter-count';
            btn.appendChild(badge);
          }
          badge.style.display = '';
          const txt = String(info.count);
          if (badge.textContent !== txt) badge.textContent = txt;
          badge.classList.toggle('is-alert', Boolean(info.alert));
        }
      });

      const feedBtnEl = bar.querySelector('button[data-sf-tool="feed"]');
      if (feedBtnEl) {
        let feedBadge = feedBtnEl.querySelector('.sf-filter-count');
        if (pendingFeedUnread > 0) {
          if (!feedBadge) {
            feedBadge = document.createElement('span');
            feedBadge.className = 'sf-filter-count is-alert';
            feedBtnEl.appendChild(feedBadge);
          }
          feedBadge.style.display = '';
          const txt = String(pendingFeedUnread);
          if (feedBadge.textContent !== txt) feedBadge.textContent = txt;
        } else if (feedBadge) {
          feedBadge.style.display = 'none';
        }
      }

      const ignBadgeEl = bar.querySelector('button[data-sf-tool="ignored"] .sf-filter-count');
      if (ignBadgeEl) {
        const txt = String(ignoredCount);
        if (ignBadgeEl.textContent !== txt) ignBadgeEl.textContent = txt;
      }

      const kanbanBtnEl = bar.querySelector('button[data-sf-tool="kanban"]');
      if (kanbanBtnEl) {
        const txt = 'Kanban (' + attendanceCount + ')';
        if (kanbanBtnEl.textContent !== txt) kanbanBtnEl.textContent = txt;
      }
      return;
    }

    lastFilterBarStructSignature = structSig;

    const primaryButtons = [
      { key: 'all', label: 'Todas', title: 'Mostrar todas as conversas do WhatsApp', count: null, alert: false },
      { key: 'active', label: 'Em Atendimento', title: 'Conversas em atendimento ativo (ordem cronológica igual ao WhatsApp)', count: attendanceCount, alert: false },
      { key: 'waiting_client', label: 'Aguardando', title: 'Conversas marcadas como Aguardando cliente', count: waitingClientCount, alert: false, extraClass: 'is-waiting-filter' },
      { key: 'unread', label: 'Não Lidas', title: 'Conversas em atendimento com mensagens não lidas', count: unreadCount, alert: unreadCount > 0 },
      { key: 'docs', label: 'Docs', title: 'Sinistros aguardando documentos pendentes', count: waitingDocsCount, alert: false },
      { key: 'sla', label: 'SLA', title: 'Sinistros com alerta ou SLA vencido', count: slaAlertCount, alert: slaAlertCount > 0 },
    ];

    bar.innerHTML = '';

    const row1 = document.createElement('div');
    row1.className = 'sf-filter-row';
    primaryButtons.forEach((btnDef) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-sf-filter-key', btnDef.key);
      btn.className =
        'sf-filter-btn' +
        (btnDef.extraClass ? ' ' + btnDef.extraClass : '') +
        (activeFilter === btnDef.key ? ' is-active' : '');
      if (btnDef.title) btn.title = btnDef.title;
      btn.innerHTML =
        '<span>' +
        escapeHtml(btnDef.label) +
        '</span>' +
        (btnDef.count !== null
          ? '<span class="sf-filter-count' +
            (btnDef.alert ? ' is-alert' : '') +
            '">' +
            btnDef.count +
            '</span>'
          : '');
      btn.addEventListener('click', () => {
        setActiveFilter(btnDef.key);
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      });
      row1.appendChild(btn);
    });
    bar.appendChild(row1);

    // Row 2: Automatic editable response-time filter tags with live counters
    const rowRt = document.createElement('div');
    rowRt.className = 'sf-filter-row is-rt-row';

    const rtPrefix = document.createElement('span');
    rtPrefix.className = 'sf-rt-prefix';
    rtPrefix.title = 'Gerenciamento de tempo sem resposta (apenas quando o cliente enviou a última mensagem)';
    rtPrefix.textContent = '⏱ Tempo:';
    rowRt.appendChild(rtPrefix);

    rtBands.forEach((band, idx) => {
      const bandCount = rtCounts[idx];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-sf-filter-key', band.key);
      btn.className =
        'sf-filter-btn ' + band.extraClass + (activeFilter === band.key ? ' is-active' : '');
      btn.title = 'Clientes sem resposta na faixa ' + band.label + ' (clique para filtrar)';
      btn.innerHTML =
        '<span class="sf-label-dot" style="background:' +
        escapeHtml(band.color) +
        ';"></span><span>' +
        escapeHtml(band.label) +
        '</span><span class="sf-filter-count' +
        (band.alert && bandCount > 0 ? ' is-alert' : '') +
        '">' +
        bandCount +
        '</span>';
      btn.addEventListener('click', () => {
        setActiveFilter(activeFilter === band.key ? 'active' : band.key);
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      });
      rowRt.appendChild(btn);
    });

    const rtConfigBtn = document.createElement('button');
    rtConfigBtn.type = 'button';
    rtConfigBtn.className = 'sf-filter-btn is-rt-config';
    rtConfigBtn.title = 'Editar faixas de tempo de resposta';
    rtConfigBtn.textContent = '⚙';
    rtConfigBtn.addEventListener('click', () => openResponseTimeConfigModal());
    rowRt.appendChild(rtConfigBtn);

    bar.appendChild(rowRt);

    // Row 3: Custom labels and queue tools
    const row2 = document.createElement('div');
    row2.className = 'sf-filter-row';

    cachedLabels.forEach((lbl, idx) => {
      const fKey = 'label:' + lbl.id;
      const lblCount = labelCounts[idx];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-sf-filter-key', fKey);
      btn.className = 'sf-filter-btn' + (activeFilter === fKey ? ' is-active' : '');
      btn.innerHTML =
        '<span class="sf-label-dot" style="background:' +
        escapeHtml(lbl.color) +
        ';"></span><span>' +
        escapeHtml(lbl.name) +
        '</span><span class="sf-filter-count"' +
        (lblCount > 0 ? '' : ' style="display:none;"') +
        '>' +
        lblCount +
        '</span>';
      btn.addEventListener('click', () => {
        setActiveFilter(activeFilter === fKey ? 'all' : fKey);
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      });
      row2.appendChild(btn);
    });

    const addLblBtn = document.createElement('button');
    addLblBtn.type = 'button';
    addLblBtn.className = 'sf-filter-btn is-add-label';
    addLblBtn.textContent = '+ Etiqueta';
    addLblBtn.addEventListener('click', () => openLabelManagerModal());
    row2.appendChild(addLblBtn);

    const feedBtn = document.createElement('button');
    feedBtn.type = 'button';
    feedBtn.setAttribute('data-sf-tool', 'feed');
    feedBtn.className = 'sf-filter-btn is-feed-btn';
    feedBtn.title = 'Importar clientes anteriores ao sistema ou conversas não lidas para Em Atendimento';
    feedBtn.innerHTML =
      '<span>Alimentar fila</span><span class="sf-filter-count is-alert"' +
      (pendingFeedUnread > 0 ? '' : ' style="display:none;"') +
      '>' +
      pendingFeedUnread +
      '</span>';
    feedBtn.addEventListener('click', () => openFeedAndImportModal());
    row2.appendChild(feedBtn);

    if (ignoredCount > 0) {
      const ignoredBtn = document.createElement('button');
      ignoredBtn.type = 'button';
      ignoredBtn.setAttribute('data-sf-tool', 'ignored');
      ignoredBtn.className = 'sf-filter-btn';
      ignoredBtn.title = 'Gerenciar oficinas, peritos e colegas fora do monitoramento do CRM';
      ignoredBtn.innerHTML =
        '<span>Ignorados</span><span class="sf-filter-count">' + ignoredCount + '</span>';
      ignoredBtn.addEventListener('click', () => openIgnoredListModal());
      row2.appendChild(ignoredBtn);
    }

    const kanbanBtn = document.createElement('button');
    kanbanBtn.type = 'button';
    kanbanBtn.setAttribute('data-sf-tool', 'kanban');
    kanbanBtn.className = 'sf-filter-btn is-kanban';
    kanbanBtn.textContent = 'Kanban (' + attendanceCount + ')';
    kanbanBtn.addEventListener('click', () => openKanbanOverlay());
    row2.appendChild(kanbanBtn);

    bar.appendChild(row2);
  }

  const CRM_CAL_SVG_HTML =
    '<svg class="sf-crm-cal-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="2.2" y="3.2" width="11.6" height="10.6" rx="1.6"/>' +
    '<line x1="2.2" y1="6.4" x2="13.8" y2="6.4"/>' +
    '<line x1="5.3" y1="1.8" x2="5.3" y2="4.2"/>' +
    '<line x1="10.7" y1="1.8" x2="10.7" y2="4.2"/>' +
    '</svg>';

  function getCrmRowStableKey(item) {
    return buildContactKey(item.name, item.phone) || 'row:' + normalizeText(item.name || '');
  }

  function createCrmRowNode(rowKey) {
    const rowEl = document.createElement('div');
    rowEl.className = 'sf-crm-row';
    rowEl.setAttribute('role', 'button');
    rowEl.setAttribute('tabindex', '0');
    rowEl.setAttribute('data-sf-row-key', rowKey);

    rowEl.innerHTML =
      '<div class="sf-crm-avatar">' +
      '<span class="sf-crm-avatar-fallback"></span>' +
      '</div>' +
      '<div class="sf-crm-body">' +
      '<div class="sf-crm-top">' +
      '<span class="sf-crm-name"></span>' +
      '<span class="sf-crm-claim-chip" style="display:none;"></span>' +
      '<span class="sf-crm-waiting-chip" style="display:none;">Aguardando cliente</span>' +
      '</div>' +
      '<div class="sf-crm-insured-sub" style="display:none;"></div>' +
      '<div class="sf-crm-meta">' +
      CRM_CAL_SVG_HTML +
      '<span class="sf-crm-days"></span>' +
      '<span class="sf-crm-sep sf-crm-rem-sep" style="display:none;">·</span>' +
      '<span class="sf-crm-reminder" style="display:none;"></span>' +
      '<span class="sf-crm-sep sf-crm-prev-sep" style="display:none;">·</span>' +
      '<span class="sf-crm-preview" style="display:none;"></span>' +
      '<span class="sf-crm-sep sf-crm-time-sep" style="display:none;">·</span>' +
      '<span class="sf-crm-time" style="display:none;"></span>' +
      '</div>' +
      '<div class="sf-crm-status-slot" style="display:none;"></div>' +
      '</div>' +
      '<span class="sf-crm-unread" style="display:none;"></span>';

    rowEl.__sfRefs = {
      avatarWrap: rowEl.querySelector('.sf-crm-avatar'),
      avatarFallback: rowEl.querySelector('.sf-crm-avatar-fallback'),
      avatarImg: null,
      nameEl: rowEl.querySelector('.sf-crm-name'),
      claimChipEl: rowEl.querySelector('.sf-crm-claim-chip'),
      waitingChipEl: rowEl.querySelector('.sf-crm-waiting-chip'),
      insuredSubEl: rowEl.querySelector('.sf-crm-insured-sub'),
      daysEl: rowEl.querySelector('.sf-crm-days'),
      remSepEl: rowEl.querySelector('.sf-crm-rem-sep'),
      remEl: rowEl.querySelector('.sf-crm-reminder'),
      prevSepEl: rowEl.querySelector('.sf-crm-prev-sep'),
      previewEl: rowEl.querySelector('.sf-crm-preview'),
      timeSepEl: rowEl.querySelector('.sf-crm-time-sep'),
      timeEl: rowEl.querySelector('.sf-crm-time'),
      statusSlotEl: rowEl.querySelector('.sf-crm-status-slot'),
      unreadEl: rowEl.querySelector('.sf-crm-unread'),
    };
    rowEl.__sfPrev = {};
    rowEl.__sfTarget = { name: '', phone: '' };

    const openTarget = () => {
      clearUserInteractionPause();
      const target = rowEl.__sfTarget;
      if (target && (target.name || target.phone)) {
        searchAndOpenInWhatsApp(target.name || target.phone, true, target.phone || '');
      }
    };
    rowEl.addEventListener('click', openTarget);
    rowEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openTarget();
      }
    });

    return rowEl;
  }

  function patchCrmRowNode(rowEl, item, isSelected) {
    const refs = rowEl.__sfRefs;
    const prev = rowEl.__sfPrev;
    rowEl.__sfTarget.name = item.name || '';
    rowEl.__sfTarget.phone = item.phone || '';

    const primaryClaim = item.claims[0] || null;
    const rowStateClass = item.hasDueReminder
      ? 'due'
      : item.isWaitingClient
        ? 'wait'
        : '';

    if (prev.rowStateClass !== rowStateClass) {
      rowEl.classList.toggle('is-reminder-due', rowStateClass === 'due');
      rowEl.classList.toggle('is-waiting-client', rowStateClass === 'wait');
      prev.rowStateClass = rowStateClass;
    }
    if (prev.isSelected !== isSelected) {
      rowEl.classList.toggle('is-selected', isSelected);
      prev.isSelected = isSelected;
    }

    const initial = getAvatarInitial(item.name);
    if (prev.initial !== initial) {
      refs.avatarFallback.textContent = initial;
      prev.initial = initial;
    }

    // Zero-flicker session-locked avatar: once loaded and painted, NEVER swap src between CDN/blob URLs
    const nextAvatarUrl =
      item.avatarUrl && isValidAvatarUrl(item.avatarUrl) ? item.avatarUrl : '';
    if (nextAvatarUrl) {
      const existingImg = refs.avatarImg;
      const isAlreadyLocked = Boolean(
        existingImg &&
          existingImg.isConnected &&
          (existingImg.getAttribute('data-sf-locked') === '1' ||
            (existingImg.complete && existingImg.naturalWidth > 0))
      );
      if (!isAlreadyLocked) {
        if (!existingImg) {
          const img = document.createElement('img');
          img.className = 'sf-crm-avatar-img';
          img.decoding = 'async';
          img.referrerPolicy = 'no-referrer';
          img.alt = item.name || '';
          img.addEventListener('load', () => {
            if (img.naturalWidth > 0) {
              img.setAttribute('data-sf-locked', '1');
            }
          });
          img.addEventListener('error', () => {
            const badSrc = img.getAttribute('src') || '';
            if (badSrc) failedAvatarUrls.add(badSrc);
            img.remove();
            if (refs.avatarImg === img) refs.avatarImg = null;
          });
          img.src = nextAvatarUrl;
          if (img.complete && img.naturalWidth > 0) {
            img.setAttribute('data-sf-locked', '1');
          }
          refs.avatarWrap.appendChild(img);
          refs.avatarImg = img;
        } else if (existingImg.getAttribute('src') !== nextAvatarUrl) {
          existingImg.src = nextAvatarUrl;
        }
      }
    }

    if (prev.name !== item.name) {
      refs.nameEl.textContent = item.name || '';
      prev.name = item.name;
    }

    const claimLabel = primaryClaim ? primaryClaim.badgeLabel || '' : '';
    const claimSev = primaryClaim ? primaryClaim.slaSeverity || '' : '';
    const claimSig = claimLabel + '|' + claimSev;
    if (prev.claimSig !== claimSig) {
      if (claimLabel) {
        refs.claimChipEl.style.display = '';
        refs.claimChipEl.textContent = claimLabel;
        refs.claimChipEl.className =
          'sf-crm-claim-chip' +
          (claimSev === 'overdue'
            ? ' is-overdue'
            : claimSev === 'warning'
              ? ' is-warning'
              : '');
      } else {
        refs.claimChipEl.style.display = 'none';
      }
      prev.claimSig = claimSig;
    }

    const showWaitChip = Boolean(item.isWaitingClient);
    if (prev.showWaitChip !== showWaitChip) {
      refs.waitingChipEl.style.display = showWaitChip ? '' : 'none';
      prev.showWaitChip = showWaitChip;
    }

    const hasDistinctInsured = Boolean(
      item.insuredName &&
        normalizeText(item.insuredName) !== normalizeText(item.name)
    );
    const insuredText = hasDistinctInsured ? 'Segurado: ' + item.insuredName : '';
    if (prev.insuredText !== insuredText) {
      if (insuredText) {
        refs.insuredSubEl.style.display = '';
        refs.insuredSubEl.textContent = insuredText;
      } else {
        refs.insuredSubEl.style.display = 'none';
      }
      prev.insuredText = insuredText;
    }

    const daysStr = formatDaysInAttendance(item.startedAt);
    if (prev.daysStr !== daysStr) {
      refs.daysEl.textContent = daysStr;
      prev.daysStr = daysStr;
    }

    const remText = item.nextReminder
      ? '⏰ ' + formatReminderDateTime(item.nextReminder.dueAtIso)
      : '';
    const remSig = remText + '|' + (item.hasDueReminder ? '1' : '0');
    if (prev.remSig !== remSig) {
      if (remText) {
        refs.remSepEl.style.display = '';
        refs.remEl.style.display = '';
        refs.remEl.textContent = remText;
        refs.remEl.classList.toggle('is-due', Boolean(item.hasDueReminder));
      } else {
        refs.remSepEl.style.display = 'none';
        refs.remEl.style.display = 'none';
      }
      prev.remSig = remSig;
    }

    const rawPreview = item.lastMessagePreview || '';
    const cleanPreview = sanitizePreviewText(rawPreview);
    const leakedOutgoingPrev =
      /^wds-ic-(read|dblcheck|check|sent|delivered)/i.test(rawPreview) ||
      previewLooksLikeMySignature(cleanPreview);
    const previewText = cleanPreview || (item.phone ? item.phone : '');
    if (prev.previewText !== previewText) {
      if (previewText) {
        refs.prevSepEl.style.display = '';
        refs.previewEl.style.display = '';
        refs.previewEl.textContent = previewText;
      } else {
        refs.prevSepEl.style.display = 'none';
        refs.previewEl.style.display = 'none';
      }
      prev.previewText = previewText;
    }

    const timeText = item.lastMessageTime || '';
    if (prev.timeText !== timeText) {
      if (timeText) {
        refs.timeSepEl.style.display = '';
        refs.timeEl.style.display = '';
        refs.timeEl.textContent = timeText;
      } else {
        refs.timeSepEl.style.display = 'none';
        refs.timeEl.style.display = 'none';
      }
      prev.timeText = timeText;
    }

    const isBrokerLastReplier = Boolean(
      item.lastMessageFromMe || item.isMarkedReplied || (leakedOutgoingPrev && item.unreadCount === 0)
    );
    const effectiveAwaitingSince = isBrokerLastReplier ? null : item.awaitingReplySince;
    const noReplyDuration = effectiveAwaitingSince
      ? formatWaitingDuration(effectiveAwaitingSince)
      : '';
    const statusMode = noReplyDuration
      ? 'noreply:' + noReplyDuration
      : isBrokerLastReplier
        ? 'replied'
        : '';
    if (prev.statusMode !== statusMode) {
      if (noReplyDuration) {
        refs.statusSlotEl.style.display = '';
        refs.statusSlotEl.className = 'sf-crm-status-slot sf-crm-noreply';
        refs.statusSlotEl.innerHTML =
          '<span class="sf-crm-noreply-dot"></span><span>Sem resposta · ' +
          escapeHtml(noReplyDuration) +
          '</span>';
      } else if (isBrokerLastReplier) {
        refs.statusSlotEl.style.display = '';
        refs.statusSlotEl.className = 'sf-crm-status-slot sf-crm-replied-chip';
        refs.statusSlotEl.textContent = '✓ Respondido · 0m';
      } else {
        refs.statusSlotEl.style.display = 'none';
        refs.statusSlotEl.className = 'sf-crm-status-slot';
      }
      prev.statusMode = statusMode;
    }

    const unreadText = item.unreadCount > 0 ? String(item.unreadCount) : '';
    if (prev.unreadText !== unreadText) {
      if (unreadText) {
        refs.unreadEl.style.display = '';
        refs.unreadEl.textContent = unreadText;
      } else {
        refs.unreadEl.style.display = 'none';
      }
      prev.unreadText = unreadText;
    }
  }

  function renderCrmContactList(paneSide) {
    if (!paneSide || !paneSide.parentElement) return;

    const isFiltering = activeFilter !== 'all';
    paneSide.classList.toggle('sf-pane-hidden', isFiltering);

    let panel = document.getElementById(CRM_LIST_ID);
    if (!isFiltering) {
      if (panel) panel.remove();
      lastCrmListSignature = '';
      lastCrmRenderedFilter = '';
      return;
    }

    // Pause list reordering smoothly while user is scrolling or typing (apply when settled)
    if (panel && lastCrmRenderedFilter === activeFilter && isUserActivelyInteracting()) {
      pendingSmoothRefresh = true;
      scheduleSmoothFlush(480);
      return;
    }

    const activeContact = extractActiveContact();
    if (!lastCrmListSignature && Date.now() - unifiedContactsCacheTs > 20) {
      invalidateUnifiedCache();
    }
    const unified = getUnifiedTrackedContactsCached();
    const isRtFilter = activeFilter.startsWith('rt:');
    const matched = unified
      .filter((item) => itemMatchesActiveFilter(item, activeFilter))
      .sort((a, b) => {
        if (isRtFilter) {
          // Inside response-time filter tags: prioritize longest waiting first within that band
          const aWait = Number(a.awaitingReplySince || Number.MAX_SAFE_INTEGER);
          const bWait = Number(b.awaitingReplySince || Number.MAX_SAFE_INTEGER);
          if (aWait !== bWait) return aWait - bWait;
        }
        // 100% WhatsApp chronological order: newest message (incoming OR outgoing) always on top
        const aTs = Number(a.lastMessageTimeMs || 0);
        const bTs = Number(b.lastMessageTimeMs || 0);
        if (aTs !== bTs) return bTs - aTs;
        const aWa = typeof a.waFeedIndex === 'number' ? a.waFeedIndex : 999999;
        const bWa = typeof b.waFeedIndex === 'number' ? b.waFeedIndex : 999999;
        if (aWa !== bWa) return aWa - bWa;
        const aDom = typeof a.domRowOrder === 'number' ? a.domRowOrder : 999999;
        const bDom = typeof b.domRowOrder === 'number' ? b.domRowOrder : 999999;
        if (aDom !== bDom) return aDom - bDom;
        return String(b.lastActivityAt || '').localeCompare(String(a.lastActivityAt || ''));
      });

    const minuteBucket = Math.floor(Date.now() / 60000);
    const listSig =
      activeFilter +
      '|' +
      minuteBucket +
      '|' +
      (activeContact ? activeContact.nome + ':' + activeContact.telefone : '') +
      '|' +
      matched
        .map(
          (i) =>
            getCrmRowStableKey(i) +
            ':' +
            i.name +
            ':' +
            (i.avatarUrl ? 'A1' : 'A0') +
            ':' +
            i.unreadCount +
            ':' +
            (i.isWaitingClient ? 'W' : '') +
            ':' +
            (i.isMarkedReplied ? 'R' : '') +
            ':' +
            (i.lastMessageFromMe ? 'M' : 'C') +
            ':' +
            Math.floor((i.lastMessageTimeMs || 0) / 10000) +
            ':' +
            (i.awaitingReplySince ? Math.floor(i.awaitingReplySince / 60000) : '') +
            ':' +
            (i.lastMessagePreview || '') +
            ':' +
            (i.lastMessageTime || '') +
            ':' +
            (i.claims[0] ? i.claims[0].badgeLabel + ':' + i.claims[0].slaSeverity : '') +
            ':' +
            (i.nextReminder ? i.nextReminder.dueAtIso : '')
        )
        .join('||');

    scheduleHydrateMissingCrmAvatars(matched);

    if (panel && listSig === lastCrmListSignature) {
      return;
    }
    lastCrmListSignature = listSig;
    lastCrmRenderedFilter = activeFilter;

    if (!panel) {
      panel = document.createElement('div');
      panel.id = CRM_LIST_ID;
      paneSide.parentElement.insertBefore(panel, paneSide);
    }

    if (!panel.dataset.sfScrollBound) {
      panel.dataset.sfScrollBound = '1';
      panel.addEventListener('scroll', markUserScrolling, { passive: true });
    }

    if (matched.length === 0) {
      if (!panel.querySelector('.sf-crm-empty')) {
        panel.innerHTML =
          '<div class="sf-crm-empty">Nenhuma conversa neste filtro no momento.<br/>' +
          '<button type="button" class="sf-crm-empty-btn" id="sf-crm-reset-filter">Voltar para Todas</button></div>';
        const resetBtn = document.getElementById('sf-crm-reset-filter');
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            setActiveFilter('all');
            renderFilterBar();
            applyChatListFilteringAndRowBadges();
          });
        }
      }
      return;
    }

    // Remove empty placeholder if transitioning from empty to populated
    const emptyNode = panel.querySelector('.sf-crm-empty');
    if (emptyNode) emptyNode.remove();

    // Keyed incremental DOM reconciliation: reuse existing rows & <img> nodes with zero photo flicker
    const existingByKey = new Map();
    Array.from(panel.children).forEach((child) => {
      const k = child.getAttribute && child.getAttribute('data-sf-row-key');
      if (k) {
        existingByKey.set(k, child);
      } else {
        child.remove();
      }
    });

    const desiredKeys = new Set();
    const orderedNodes = [];

    for (let idx = 0; idx < matched.length; idx++) {
      const item = matched[idx];
      let rowKey = getCrmRowStableKey(item);
      if (desiredKeys.has(rowKey)) rowKey = rowKey + '#' + idx;
      desiredKeys.add(rowKey);

      const isSelected = Boolean(
        activeContact &&
          contactMatchesTarget(item.name, item.phone, activeContact.nome, activeContact.telefone)
      );

      let rowEl = existingByKey.get(rowKey);
      if (!rowEl) {
        rowEl = createCrmRowNode(rowKey);
      }
      patchCrmRowNode(rowEl, item, isSelected);
      orderedNodes.push(rowEl);
    }

    // Remove rows that no longer match the active filter
    existingByKey.forEach((node, key) => {
      if (!desiredKeys.has(key)) {
        node.remove();
      }
    });

    // Apply minimal DOM moves only where visual order actually changed (preserves scroll & <img> frames)
    for (let idx = 0; idx < orderedNodes.length; idx++) {
      const targetNode = orderedNodes[idx];
      const currentAtIdx = panel.children[idx];
      if (currentAtIdx !== targetNode) {
        panel.insertBefore(targetNode, currentAtIdx || null);
      }
    }
  }

  function applyChatListFilteringAndRowBadges() {
    if (isWhatsAppAudioBusy()) {
      enterAudioFreezeMode('apply-defer');
      return;
    }
    const paneSide = document.getElementById('pane-side');
    if (!paneSide) return;

    if (isUserActivelyInteracting()) {
      pendingSmoothRefresh = true;
      scheduleSmoothFlush(480);
      return;
    }

    const isCrmListVisible = activeFilter !== 'all';
    const rowEntries = getChatListRows(paneSide);

    // Capture live WhatsApp #pane-side vertical visual order (translateY) as real-time tie-breaker
    const nextDomOrder = new Map();
    const sortedDomRows = rowEntries
      .map((entry, idx) => {
        const wrapper = entry.wrapper || entry.row;
        const styleAttr = (wrapper && wrapper.getAttribute && wrapper.getAttribute('style')) || '';
        const tyMatch =
          styleAttr.match(/translateY\\(([-\\d.]+)px\\)/i) ||
          styleAttr.match(/translate3d\\([^,]+,\\s*([-\\d.]+)px/i);
        const yPos = tyMatch ? parseFloat(tyMatch[1]) : idx * 72;
        return { row: entry.row, yPos, idx };
      })
      .sort((a, b) => (a.yPos !== b.yPos ? a.yPos - b.yPos : a.idx - b.idx));
    sortedDomRows.forEach((item, pos) => {
      const t = extractRowTitle(item.row);
      const norm = normalizeText(t);
      if (norm && !nextDomOrder.has(norm)) nextDomOrder.set(norm, pos);
    });
    if (nextDomOrder.size > 0) {
      domRowOrderMap = nextDomOrder;
    }

    // Passively capture fresh message previews, times, unread counts, and awaiting-reply timestamps
    // Per-row text snapshot avoids expensive cloneNode / querySelectorAll on unchanged rows
    rowEntries.forEach(({ row }) => {
      const rowTitle = extractRowTitle(row);
      if (!rowTitle || isInvalidContactText(rowTitle)) return;

      const ignoredEntry = findIgnoredContactEntry(rowTitle, rowTitle);
      const matchingClaims = ignoredEntry
        ? []
        : cachedClaims.filter((c) => claimMatchesContact(c, rowTitle, rowTitle));
      const primaryClaim = matchingClaims[0] || null;
      const manualAtt = ignoredEntry ? null : findManualAttendanceForContact(rowTitle, rowTitle);
      const customLabels = ignoredEntry ? [] : getLabelsForContact(rowTitle, rowTitle, primaryClaim);
      const reminders = ignoredEntry ? [] : getRemindersForContact(rowTitle, rowTitle, primaryClaim);
      const waitingEntry = ignoredEntry ? null : findWaitingClientEntry(rowTitle, rowTitle);
      let repliedEntry = ignoredEntry ? null : findMarkedRepliedEntry(rowTitle, rowTitle);
      let dismissedEntry = ignoredEntry ? null : findDismissedQueueEntry(rowTitle, rowTitle);

      const isTracked =
        !ignoredEntry &&
        (matchingClaims.length > 0 ||
          Boolean(manualAtt) ||
          customLabels.length > 0 ||
          Boolean(waitingEntry) ||
          Boolean(repliedEntry));

      const trackedPhone = primaryClaim
        ? (primaryClaim.whatsappPhone || primaryClaim.clientPhone)
        : (manualAtt ? manualAtt.phone : '');

      // Only look up avatar once per contact if not already cached in memory
      if (!ignoredEntry && !lookupCachedAvatarUrl(rowTitle, trackedPhone, null)) {
        const rowAvatar = extractAvatarUrlFromElement(row);
        if (rowAvatar) {
          cacheAvatarUrl(rowTitle, trackedPhone, rowAvatar);
        }
      }

      if (isTracked) {
        const quickUnreadEl =
          row.querySelector('[data-testid="icon-unread-count"], [data-icon="unread-count"], [aria-label*="não lida" i], [aria-label*="nao lida" i], [aria-label*="unread" i]');
        const quickRowText =
          (row.textContent || '').trim() +
          '|U:' +
          (quickUnreadEl ? (quickUnreadEl.textContent || '1').trim() : '0') +
          '|M:' +
          (rowHasOutgoingStatusIcon(row) ? '1' : '0');
        if (row.__sfLastMetaSnap !== quickRowText) {
          row.__sfLastMetaSnap = quickRowText;
          const meta = extractRowMetadata(row, rowTitle);

          // Auto-wake if a dismissed contact sends a brand-new incoming message
          if (dismissedEntry && hasNewIncomingSinceSnapshot(dismissedEntry, meta, 'row', rowTitle, trackedPhone)) {
            clearDismissedQueueForContact(rowTitle, trackedPhone);
            dismissedEntry = null;
          }

          // Auto-wake if a contact marked as "Respondido" sends a brand-new incoming message
          if (repliedEntry && hasNewIncomingSinceSnapshot(repliedEntry, meta, 'row', rowTitle, trackedPhone)) {
            clearMarkedRepliedForContact(rowTitle, trackedPhone);
            repliedEntry = null;
          }

          // If client replied with unread message, automatically clear "Aguardando cliente"
          if (meta.unreadCount > 0 && waitingEntry) {
            clearWaitingClientForContact(rowTitle, trackedPhone);
          }

          const existingDir = findDirectoryEntryForContact(rowTitle, trackedPhone);
          const timerState = resolveResponseTimerState(existingDir, {
            source: 'row',
            isFromMe: meta.isFromMe,
            unreadCount: meta.unreadCount,
            preview: meta.preview,
            timeText: meta.timeText,
            suppressed: Boolean(repliedEntry || dismissedEntry),
          });
          if (timerState.lastMessageFromMe) {
            clearContactUnreadLocallyAndNotify(rowTitle, trackedPhone);
          }

          saveContactDirectoryEntry(
            rowTitle,
            trackedPhone,
            {
              lastMessagePreview: meta.preview,
              lastMessageTime: meta.timeText,
              ...timerState,
              avatarUrl: meta.avatarUrl || undefined,
            },
            true
          );
        }
      }

      // Skip DOM badge mutations on hidden #pane-side rows when viewing CRM filter list
      if (isCrmListVisible) return;

      // Render quiet read-only status badges on native WhatsApp rows (no inline action buttons!)
      const hasAnyBadge =
        Boolean(ignoredEntry) ||
        (!dismissedEntry && matchingClaims.length > 0) ||
        Boolean(manualAtt) ||
        Boolean(waitingEntry) ||
        Boolean(repliedEntry) ||
        customLabels.length > 0 ||
        reminders.length > 0;

      const badgeSig =
        rowTitle +
        '||' +
        (ignoredEntry ? 'ign:' + (ignoredEntry.category || '') : '') +
        '||' +
        (dismissedEntry ? 'dis' : '') +
        '||' +
        matchingClaims.map((c) => c.badgeLabel + ':' + c.slaSeverity).join('|') +
        '||' +
        (manualAtt ? manualAtt.key : '') +
        '||' +
        (waitingEntry ? 'wait' : '') +
        '||' +
        (repliedEntry ? 'rep' : '') +
        '||' +
        customLabels.map((l) => l.id + ':' + l.name).join('|') +
        '||' +
        reminders.length;

      let badgeRow = row.querySelector('.sf-row-badges');
      if (hasAnyBadge) {
        if (!badgeRow || badgeRow.getAttribute('data-sf-sig') !== badgeSig) {
          if (badgeRow) badgeRow.remove();
          const host = findRowBadgeHost(row);
          if (host) {
            badgeRow = document.createElement('div');
            badgeRow.className = 'sf-row-badges';
            badgeRow.setAttribute('data-sf-sig', badgeSig);

            if (ignoredEntry) {
              const ignTag = document.createElement('span');
              ignTag.className = 'sf-row-tag is-ignored';
              ignTag.textContent = 'Fora do CRM · ' + (ignoredEntry.category || 'Ignorado');
              badgeRow.appendChild(ignTag);
            } else {
              if (!dismissedEntry) {
                matchingClaims.slice(0, 2).forEach((claim) => {
                  const tag = document.createElement('span');
                  tag.className =
                    'sf-row-tag' +
                    (claim.slaSeverity === 'overdue'
                      ? ' is-overdue'
                      : claim.slaSeverity === 'warning'
                        ? ' is-warning'
                        : '');
                  tag.textContent = claim.badgeLabel;
                  badgeRow.appendChild(tag);
                });
              }

              if (waitingEntry) {
                const waitTag = document.createElement('span');
                waitTag.className = 'sf-row-tag is-waiting';
                waitTag.textContent = 'Aguardando cliente';
                badgeRow.appendChild(waitTag);
              } else if (repliedEntry) {
                const repTag = document.createElement('span');
                repTag.className = 'sf-row-tag is-replied';
                repTag.textContent = '✓ Respondido';
                badgeRow.appendChild(repTag);
              } else if (manualAtt && matchingClaims.length === 0) {
                const attTag = document.createElement('span');
                attTag.className = 'sf-row-tag is-attendance';
                attTag.textContent = 'Em Atendimento';
                badgeRow.appendChild(attTag);
              }

              customLabels.slice(0, 2).forEach((lbl) => {
                const tag = document.createElement('span');
                tag.className = 'sf-row-tag is-custom';
                tag.innerHTML =
                  '<span class="sf-label-dot" style="background:' +
                  escapeHtml(lbl.color) +
                  ';"></span><span>' +
                  escapeHtml(lbl.name) +
                  '</span>';
                badgeRow.appendChild(tag);
              });

              if (reminders.length > 0) {
                const remTag = document.createElement('span');
                remTag.className = 'sf-row-tag is-reminder';
                remTag.textContent = 'Retorno';
                badgeRow.appendChild(remTag);
              }
            }

            host.appendChild(badgeRow);
          }
        }
      } else if (badgeRow) {
        badgeRow.remove();
      }
    });

    // Also update metadata from the currently open chat in #main (skip while audio is recording or playing)
    if (!isWhatsAppAudioBusy()) {
      const activeContact = extractActiveContact();
      if (
        activeContact &&
        (activeContact.nome || activeContact.telefone) &&
        !isActiveChatGroup() &&
        !findIgnoredContactEntry(activeContact.nome, activeContact.telefone)
      ) {
        const mainMeta = extractLatestMainMessageMeta();
        if (mainMeta) {
          let activeReplied = findMarkedRepliedEntry(activeContact.nome, activeContact.telefone);
          let activeDismissed = findDismissedQueueEntry(activeContact.nome, activeContact.telefone);

          if (activeReplied && hasNewIncomingSinceSnapshot(activeReplied, mainMeta, 'main', activeContact.nome, activeContact.telefone)) {
            clearMarkedRepliedForContact(activeContact.nome, activeContact.telefone);
            activeReplied = null;
          }
          if (activeDismissed && hasNewIncomingSinceSnapshot(activeDismissed, mainMeta, 'main', activeContact.nome, activeContact.telefone)) {
            clearDismissedQueueForContact(activeContact.nome, activeContact.telefone);
            activeDismissed = null;
          }

          const existingDir = findDirectoryEntryForContact(activeContact.nome, activeContact.telefone);
          const sameStateAlreadyRecorded = Boolean(
            existingDir &&
              mainMeta.timeText &&
              existingDir.lastMessageTime === mainMeta.timeText &&
              Boolean(existingDir.lastMessageFromMe) === Boolean(mainMeta.isFromMe) &&
              (!mainMeta.preview || existingDir.lastMessagePreview === mainMeta.preview)
          );

          if (!sameStateAlreadyRecorded) {
            const timerState = resolveResponseTimerState(existingDir, {
              source: 'main',
              isFromMe: mainMeta.isFromMe,
              unreadCount: 0,
              preview: mainMeta.preview,
              timeText: mainMeta.timeText,
              suppressed: Boolean(activeReplied || activeDismissed),
            });
            if (timerState.lastMessageFromMe) {
              clearContactUnreadLocallyAndNotify(activeContact.nome, activeContact.telefone);
            }
            saveContactDirectoryEntry(
              activeContact.nome,
              activeContact.telefone,
              {
                lastMessagePreview: mainMeta.preview || undefined,
                lastMessageTime: mainMeta.timeText || undefined,
                ...timerState,
                lastDomUnread: 0,
              },
              true
            );
          }
        }
      }
    }

    renderCrmContactList(paneSide);
  }

  function renderHeaderCluster() {
    const header = getHeaderEl();
    if (!header) return;

    const contact = extractActiveContact();
    const ignoredEntry = contact
      ? findIgnoredContactEntry(contact.nome, contact.telefone)
      : null;
    const matchingClaims = contact
      ? cachedClaims.filter((c) => claimMatchesContact(c, contact.nome, contact.telefone))
      : [];
    const primaryClaim = matchingClaims[0] || null;
    const manualAtt = contact
      ? findManualAttendanceForContact(contact.nome, contact.telefone)
      : null;
    const waitingEntry = contact
      ? findWaitingClientEntry(contact.nome, contact.telefone)
      : null;
    const repliedEntry = contact
      ? findMarkedRepliedEntry(contact.nome, contact.telefone)
      : null;
    const dismissedEntry = contact
      ? findDismissedQueueEntry(contact.nome, contact.telefone)
      : null;
    const contactLabels = contact
      ? getLabelsForContact(contact.nome, contact.telefone, primaryClaim)
      : [];

    // Immediately mark currently opened chat as read in background unreadMap & local Store feed
    if (document.visibilityState === 'visible' && contact) {
      clearStoreFeedUnreadForContact(contact.nome, contact.telefone);
      const keysToMarkRead = [];
      matchingClaims.forEach((c) => {
        if (cachedUnreadMap[c.protocol]) keysToMarkRead.push(c.protocol);
      });
      if (manualAtt && cachedUnreadMap[manualAtt.key]) {
        keysToMarkRead.push(manualAtt.key);
      }
      if (keysToMarkRead.length > 0 && chrome.runtime && chrome.runtime.sendMessage) {
        keysToMarkRead.forEach((k) => delete cachedUnreadMap[k]);
        saveContactDirectoryEntry(contact.nome, contact.telefone, { lastDomUnread: 0 }, true);
        chrome.runtime.sendMessage({ type: 'SF_MARK_KEY_READ', keys: keysToMarkRead });
      }
    }

    const sigStateStr =
      (cachedSignatureConfig && cachedSignatureConfig.enabled ? '1' : '0') +
      ':' +
      ((cachedSignatureConfig && cachedSignatureConfig.text) || '');

    const sig =
      (contact ? contact.nome + '|' + contact.telefone : 'none') +
      '::' +
      matchingClaims.map((c) => c.protocol + ':' + c.stage + ':' + c.slaSeverity).join(',') +
      '::' +
      (manualAtt ? manualAtt.key : 'noatt') +
      '::' +
      (waitingEntry ? 'wait' : 'nowait') +
      '::' +
      (repliedEntry ? 'rep' : 'norep') +
      '::' +
      (ignoredEntry ? 'ign:' + (ignoredEntry.category || '') : 'noign') +
      '::' +
      (dismissedEntry ? 'dis' : 'nodis') +
      '::' +
      sigStateStr +
      '::' +
      contactLabels.map((l) => l.id).join(',');

    // Mount dedicated CRM toolbar dock right below WhatsApp's native #main header
    const mainEl = document.getElementById('main') || header.parentElement;
    let headerHost = header;
    while (headerHost && headerHost.parentElement && headerHost.parentElement !== mainEl) {
      headerHost = headerHost.parentElement;
    }
    const mountParent = (headerHost && headerHost.parentElement) || header.parentElement;

    let cluster = document.getElementById(CLUSTER_ID);
    if (cluster && mountParent && cluster.parentElement !== mountParent) {
      cluster.remove();
      cluster = null;
    }
    if (cluster && sig === lastHeaderSignature) return;
    lastHeaderSignature = sig;

    if (!cluster) {
      cluster = document.createElement('div');
      cluster.id = CLUSTER_ID;
      cluster.className = 'sf-header-cluster';
      if (headerHost && headerHost.insertAdjacentElement) {
        headerHost.insertAdjacentElement('afterend', cluster);
      } else if (mountParent) {
        mountParent.prepend(cluster);
      }
    }

    cluster.innerHTML = '';

    const svgIcon = (pathMarkup) =>
      '<svg class="sf-btn-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
      pathMarkup +
      '</svg>';

    const addDivider = () => {
      const sep = document.createElement('span');
      sep.className = 'sf-dock-sep';
      sep.setAttribute('aria-hidden', 'true');
      cluster.appendChild(sep);
    };

    // === GROUP 0: Active Claim Context (only when client has a claim) ===
    if (matchingClaims.length > 0 || primaryClaim) {
      const claimGroup = document.createElement('div');
      claimGroup.className = 'sf-dock-group';

      matchingClaims.forEach((claim) => {
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'sf-claim-balloon';
        if (claim.slaSeverity === 'overdue') tag.classList.add('is-overdue');
        else if (claim.slaSeverity === 'warning') tag.classList.add('is-warning');
        tag.title = claim.protocol + ' · ' + claim.stage + ' (clique para ver resumo)';
        tag.textContent = claim.badgeLabel;
        tag.addEventListener('click', () => openQuickSummaryModal(claim));
        claimGroup.appendChild(tag);
      });

      if (primaryClaim) {
        const stageSelect = document.createElement('select');
        stageSelect.className = 'sf-stage-select';
        stageSelect.title = 'Alterar etapa do sinistro ' + primaryClaim.protocol;
        CLAIM_STAGES.forEach((st) => {
          const opt = document.createElement('option');
          opt.value = st;
          opt.textContent = st;
          if (st === primaryClaim.stage) opt.selected = true;
          stageSelect.appendChild(opt);
        });
        stageSelect.addEventListener('change', (e) => {
          const nextStage = e.target.value;
          sendClaimEvent(
            { type: 'stage_change', protocol: primaryClaim.protocol, stage: nextStage },
            primaryClaim.protocol + ' movido para "' + nextStage + '".'
          );
        });
        claimGroup.appendChild(stageSelect);
      }

      cluster.appendChild(claimGroup);
      addDivider();
    }

    // === GROUP 1: Primary Action (Abrir sinistro) ===
    const primaryGroup = document.createElement('div');
    primaryGroup.className = 'sf-dock-group';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'sf-open-claim-btn';
    const openBtnHtml =
      svgIcon('<circle cx="8" cy="8" r="5.8"/><path d="M8 5.2v5.6M5.2 8h5.6"/>') +
      '<span>Abrir sinistro</span>';
    openBtn.innerHTML = openBtnHtml;
    openBtn.title = 'Capturar conversa e abrir Comunicado Rápido no Flow (SinistroFlow)';
    openBtn.addEventListener('click', () => {
      openBtn.disabled = true;
      openBtn.textContent = 'Carregando...';
      resolveActiveContactWithPhoneAsync()
        .then((resolved) => {
          openBtn.disabled = false;
          openBtn.innerHTML = openBtnHtml;
          const nome = (resolved && resolved.nome) || '';
          const telefone = (resolved && resolved.telefone) || '';
          if (nome || telefone) {
            launchOpenClaim(nome, telefone);
          } else {
            openConfirmationPopup('', '');
          }
        })
        .catch(() => {
          openBtn.disabled = false;
          openBtn.innerHTML = openBtnHtml;
          const fallback = extractActiveContact() || { nome: '', telefone: '' };
          if (fallback.nome || fallback.telefone) {
            launchOpenClaim(fallback.nome, fallback.telefone);
          } else {
            openConfirmationPopup('', '');
          }
        });
    });
    primaryGroup.appendChild(openBtn);
    cluster.appendChild(primaryGroup);

    addDivider();

    // === GROUP 2: Queue & Status Controls ===
    const queueGroup = document.createElement('div');
    queueGroup.className = 'sf-dock-group';

    if (!ignoredEntry) {
      const waitingBtn = document.createElement('button');
      waitingBtn.type = 'button';
      waitingBtn.className =
        'sf-crm-btn is-queue-waiting' + (waitingEntry ? ' is-waiting-active' : '');
      waitingBtn.innerHTML =
        svgIcon('<circle cx="8" cy="8" r="5.8"/><path d="M8 4.8V8l2.2 1.4"/>') +
        '<span>Aguardando</span>';
      waitingBtn.title = waitingEntry
        ? 'Marcado como Aguardando cliente — clique para remover'
        : 'Marcar como Aguardando cliente (contorno amarelo e filtro próprio)';
      waitingBtn.addEventListener('click', () => toggleWaitingClientForActiveChat(contact, primaryClaim));
      queueGroup.appendChild(waitingBtn);

      const repliedBtn = document.createElement('button');
      repliedBtn.type = 'button';
      repliedBtn.className =
        'sf-crm-btn is-queue-replied' + (repliedEntry ? ' is-replied-active' : '');
      repliedBtn.innerHTML =
        svgIcon('<path d="M1.8 8.6l2.6 2.6L10 5.4"/><path d="M6.8 11.2l1.2 1.2 6.2-6.4"/>') +
        '<span>Respondido</span>';
      repliedBtn.title = repliedEntry
        ? 'Marcado como respondido — aguardando nova mensagem do cliente (clique para desfazer)'
        : 'Deixar como respondido e aguardando nova mensagem (silencia Sem resposta até chegar nova msg)';
      repliedBtn.addEventListener('click', () => toggleMarkedRepliedForActiveChat(contact, primaryClaim));
      queueGroup.appendChild(repliedBtn);
    }

    const isInAttendanceQueue =
      !ignoredEntry &&
      Boolean(manualAtt || waitingEntry || repliedEntry || (primaryClaim && !dismissedEntry));
    if (isInAttendanceQueue) {
      const resetNewBtn = document.createElement('button');
      resetNewBtn.type = 'button';
      resetNewBtn.className = 'sf-finish-btn';
      resetNewBtn.innerHTML =
        svgIcon('<path d="M4.2 6.2H2V3.8"/><path d="M2.2 6.1A5.6 5.6 0 1 1 3.4 11"/>') +
        '<span>Voltar p/ Novo</span>';
      resetNewBtn.title =
        'Retirar esta conversa da fila Em Atendimento e voltar ao estado Novo';
      resetNewBtn.addEventListener('click', () =>
        resetChatToNew(contact, primaryClaim, manualAtt)
      );
      queueGroup.appendChild(resetNewBtn);
    } else if (!ignoredEntry && !isActiveChatGroup() && contact && (contact.nome || contact.telefone)) {
      const addQueueBtn = document.createElement('button');
      addQueueBtn.type = 'button';
      addQueueBtn.className = 'sf-crm-btn is-add-attendance';
      addQueueBtn.innerHTML =
        svgIcon('<circle cx="6.2" cy="5.4" r="2.4"/><path d="M2 13a4.2 4.2 0 0 1 8.4 0"/><path d="M12.5 5v4.6M10.2 7.3h4.6"/>') +
        '<span>+ Atendimento</span>';
      addQueueBtn.title =
        'Adicionar esta conversa (ex.: cliente anterior ao sistema) à aba Em Atendimento';
      addQueueBtn.addEventListener('click', () => addActiveChatToAttendance(contact, primaryClaim));
      queueGroup.appendChild(addQueueBtn);
    }

    if (!isActiveChatGroup() && contact && (contact.nome || contact.telefone)) {
      const ignoreBtn = document.createElement('button');
      ignoreBtn.type = 'button';
      ignoreBtn.className = 'sf-crm-btn' + (ignoredEntry ? ' is-ignored-active' : '');
      ignoreBtn.innerHTML =
        svgIcon('<circle cx="8" cy="8" r="5.6"/><path d="M4 4l8 8"/>') +
        '<span>' +
        escapeHtml(
          ignoredEntry
            ? 'Fora do CRM · ' + (ignoredEntry.category || 'Ignorado')
            : 'Não monitorar'
        ) +
        '</span>';
      ignoreBtn.title = ignoredEntry
        ? 'Este contato está fora do ciclo do CRM — clique para voltar a monitorar'
        : 'Impedir que Oficina, Perito ou Colega entre na fila Em Atendimento';
      ignoreBtn.addEventListener('click', () => {
        if (ignoredEntry) {
          removeIgnoredContact(contact.nome, contact.telefone, ignoredEntry.key);
        } else {
          openIgnoreContactModal(contact, primaryClaim);
        }
      });
      queueGroup.appendChild(ignoreBtn);
    }

    if (queueGroup.children.length > 0) {
      cluster.appendChild(queueGroup);
      addDivider();
    }

    // === GROUP 3: Daily Attendance Tools ===
    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'sf-dock-group';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sf-crm-btn';
    copyBtn.innerHTML =
      svgIcon('<rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M3.5 10.5H3a1.2 1.2 0 0 1-1.2-1.2V3A1.2 1.2 0 0 1 3 1.8h6.3A1.2 1.2 0 0 1 10.5 3v.5"/>') +
      '<span>Copiar</span>';
    copyBtn.title = 'Copiar nome e número de WhatsApp do contato';
    copyBtn.addEventListener('click', () => {
      copyBtn.disabled = true;
      resolveActiveContactWithPhoneAsync()
        .then((resolved) => {
          copyBtn.disabled = false;
          const nome = (resolved && resolved.nome) || (contact && contact.nome) || '';
          const telefone = (resolved && resolved.telefone) || (contact && contact.telefone) || '';
          const payload = nome && telefone ? nome + ' - ' + telefone : nome || telefone;
          if (!payload) {
            showToast('Não foi possível identificar o contato aberto.');
            return;
          }
          copyTextToClipboard(payload).then(() => {
            showToast('Contato copiado: ' + payload);
          });
        })
        .catch(() => {
          copyBtn.disabled = false;
          showToast('Não foi possível copiar o contato.');
        });
    });
    toolsGroup.appendChild(copyBtn);

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'sf-crm-btn';
    noteBtn.innerHTML =
      svgIcon('<path d="M3.2 2.4h9.6a1 1 0 0 1 1 1v9.2a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1V3.4a1 1 0 0 1 1-1z"/><path d="M5.2 5.8h5.6M5.2 8.4h5.6M5.2 11h3.4"/>') +
      '<span>Notas</span>';
    noteBtn.title = 'Anotações e lembrete de retorno com alerta no Chrome';
    noteBtn.addEventListener('click', () => openNotesAndReminderModal(contact, primaryClaim));
    toolsGroup.appendChild(noteBtn);

    const msgsBtn = document.createElement('button');
    msgsBtn.type = 'button';
    msgsBtn.className = 'sf-crm-btn';
    msgsBtn.innerHTML =
      svgIcon('<path d="M2.5 3.4A1.2 1.2 0 0 1 3.7 2.2h8.6a1.2 1.2 0 0 1 1.2 1.2v6.2a1.2 1.2 0 0 1-1.2 1.2H6.4L3 13.6v-2.8h-.5a1.2 1.2 0 0 1 0-2.4z"/><path d="M5.2 5.6h5.6M5.2 8h3.8"/>') +
      '<span>Mensagens</span>';
    msgsBtn.title = 'Mensagens rápidas (checklist, dados bancários, status)';
    msgsBtn.addEventListener('click', () => openQuickMessagesModal(contact, primaryClaim));
    toolsGroup.appendChild(msgsBtn);

    // Segmented Assinatura + Edit Pencil
    const isSigOn = Boolean(
      cachedSignatureConfig && cachedSignatureConfig.enabled && cachedSignatureConfig.text
    );
    const sigSplit = document.createElement('div');
    sigSplit.className = 'sf-btn-split';

    const sigBtn = document.createElement('button');
    sigBtn.type = 'button';
    sigBtn.className = 'sf-crm-btn' + (isSigOn ? ' is-sig-active' : '');
    sigBtn.innerHTML =
      svgIcon('<path d="M2.5 13.5h11"/><path d="M3.5 10.5l6.8-6.8a1.4 1.4 0 0 1 2 2l-6.8 6.8-2.6.6.6-2.6z"/>') +
      '<span>Assinatura</span>';
    sigBtn.title = isSigOn
      ? 'Assinatura ativa (' + cachedSignatureConfig.text + ') — clique para desativar'
      : 'Clique para ativar assinatura automática nas mensagens';
    sigBtn.addEventListener('click', () => {
      if (!cachedSignatureConfig || !cachedSignatureConfig.text) {
        openSignatureModal();
        return;
      }
      const nextCfg = {
        ...cachedSignatureConfig,
        enabled: !cachedSignatureConfig.enabled,
      };
      cachedSignatureConfig = nextCfg;
      chrome.storage.local.set({ signatureConfig: nextCfg });
      lastHeaderSignature = '';
      renderHeaderCluster();
      showToast(
        nextCfg.enabled
          ? 'Assinatura ativada (' + nextCfg.text + ').'
          : 'Assinatura desativada.'
      );
    });
    sigSplit.appendChild(sigBtn);

    const editSigBtn = document.createElement('button');
    editSigBtn.type = 'button';
    editSigBtn.className = 'sf-crm-icon-btn' + (isSigOn ? ' is-sig-active' : '');
    editSigBtn.title = 'Editar texto da assinatura';
    editSigBtn.setAttribute('aria-label', 'Editar assinatura');
    editSigBtn.innerHTML = svgIcon(
      '<path d="M11.3 2.5a1.5 1.5 0 0 1 2.1 2.1L5.6 12.4 2.5 13.5l1.1-3.1 7.7-7.9z"/>'
    );
    editSigBtn.addEventListener('click', () => openSignatureModal());
    sigSplit.appendChild(editSigBtn);
    toolsGroup.appendChild(sigSplit);

    const mediaBtn = document.createElement('button');
    mediaBtn.type = 'button';
    mediaBtn.className = 'sf-crm-btn';
    mediaBtn.innerHTML =
      svgIcon('<path d="M2 4.2A1.2 1.2 0 0 1 3.2 3h3l1.3 1.5h5.3A1.2 1.2 0 0 1 14 5.7v6.1a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 11.8V4.2z"/>') +
      '<span>Mídias</span>';
    mediaBtn.title = 'Selecionar e baixar fotos e documentos desta conversa';
    mediaBtn.addEventListener('click', () => openMediaDownloaderModal(contact));
    toolsGroup.appendChild(mediaBtn);

    const labelsBtn = document.createElement('button');
    labelsBtn.type = 'button';
    labelsBtn.className = 'sf-crm-btn';
    labelsBtn.innerHTML =
      svgIcon('<path d="M2.2 8.2V3.4A1.2 1.2 0 0 1 3.4 2.2h4.8l5.4 5.4a1.2 1.2 0 0 1 0 1.7l-4.3 4.3a1.2 1.2 0 0 1-1.7 0L2.2 8.2z"/><circle cx="5.4" cy="5.4" r="0.8"/>') +
      '<span>Etiquetas</span>' +
      (contactLabels.length > 0
        ? '<span class="sf-crm-btn-badge">' + contactLabels.length + '</span>'
        : '');
    labelsBtn.title = 'Gerenciar etiquetas deste contato';
    labelsBtn.addEventListener('click', () => openContactLabelsModal(contact, primaryClaim));
    toolsGroup.appendChild(labelsBtn);

    cluster.appendChild(toolsGroup);
  }

  function scanWhatsAppUnreadChats() {
    if (isWhatsAppAudioBusy()) return;
    const paneSide = document.getElementById('pane-side');
    if (!paneSide) return;
    const rowEntries = getChatListRows(paneSide);
    const hasStoreFeed = Array.isArray(storeChatFeedCache) && storeChatFeedCache.length > 0;
    if (rowEntries.length === 0 && !hasStoreFeed) return;

    const activeChatContact = extractActiveContact();
    const unreadByKey = {};
    const seenReadKeys = [];
    const domSeenKeys = new Set();

    rowEntries.forEach(({ row }) => {
      const rowTitle = extractRowTitle(row);
      if (!rowTitle) return;

      if (findIgnoredContactEntry(rowTitle, rowTitle)) {
        return;
      }

      const unreadBadgeEl =
        row.querySelector('[data-testid="icon-unread-count"]') ||
        row.querySelector('[data-icon="unread-count"]') ||
        row.querySelector('[aria-label*="não lida" i]') ||
        row.querySelector('[aria-label*="nao lida" i]') ||
        row.querySelector('[aria-label*="não lido" i]') ||
        row.querySelector('[aria-label*="unread" i]');

      const rawCount = unreadBadgeEl
        ? (unreadBadgeEl.textContent || '').replace(/\\D/g, '')
        : '';
      const unreadCount = unreadBadgeEl ? (rawCount ? parseInt(rawCount, 10) : 1) : 0;

      const previewEl =
        unreadCount > 0
          ? row.querySelector('[data-testid="last-msg-status"]')?.parentElement ||
            row.querySelector('span[dir="ltr"][title]') ||
            row.querySelector('[data-testid="cell-frame-secondary"] span[title]')
          : null;
      const preview = previewEl ? (previewEl.textContent || '').trim().slice(0, 80) : '';

      const rowIsFromMe =
        unreadCount > 0 ? rowHasOutgoingStatusIcon(row) || previewLooksLikeMySignature(preview) : false;
      let repliedEntry = findMarkedRepliedEntry(rowTitle, rowTitle);
      let dismissedEntry = findDismissedQueueEntry(rowTitle, rowTitle);
      if (repliedEntry || dismissedEntry) {
        const fullRowMeta = extractRowMetadata(row, rowTitle);
        const metaForCheck = {
          unreadCount: Math.max(unreadCount, Number(fullRowMeta.unreadCount || 0)),
          preview: fullRowMeta.preview || preview,
          timeText: fullRowMeta.timeText || '',
          isFromMe: Boolean(rowIsFromMe || fullRowMeta.isFromMe),
        };
        if (repliedEntry && hasNewIncomingSinceSnapshot(repliedEntry, metaForCheck, 'row', rowTitle, rowTitle)) {
          clearMarkedRepliedForContact(rowTitle, rowTitle);
          repliedEntry = null;
        }
        if (dismissedEntry && hasNewIncomingSinceSnapshot(dismissedEntry, metaForCheck, 'row', rowTitle, rowTitle)) {
          clearDismissedQueueForContact(rowTitle, rowTitle);
          dismissedEntry = null;
        }
      }

      const suppressUnread = Boolean(repliedEntry || dismissedEntry || rowIsFromMe);

      let matchedClaim = false;
      cachedClaims.forEach((claim) => {
        if (claimMatchesContact(claim, rowTitle, rowTitle)) {
          matchedClaim = true;
          domSeenKeys.add(claim.protocol);
          const currentlyOpen =
            document.visibilityState === 'visible' &&
            activeChatContact &&
            claimMatchesContact(claim, activeChatContact.nome, activeChatContact.telefone);
          if (unreadCount > 0 && !currentlyOpen && !suppressUnread) {
            unreadByKey[claim.protocol] = { unreadCount, preview, clientName: claim.clientName };
          } else {
            seenReadKeys.push(claim.protocol);
          }
        }
      });

      const manualAtt = !matchedClaim ? findManualAttendanceForContact(rowTitle, rowTitle) : null;
      if (manualAtt) {
        domSeenKeys.add(manualAtt.key);
        const currentlyOpen =
          document.visibilityState === 'visible' &&
          activeChatContact &&
          contactMatchesTarget(
            manualAtt.name,
            manualAtt.phone,
            activeChatContact.nome,
            activeChatContact.telefone
          );
        if (unreadCount > 0 && !currentlyOpen && !suppressUnread) {
          unreadByKey[manualAtt.key] = {
            unreadCount,
            preview,
            clientName: manualAtt.name || rowTitle,
          };
        } else {
          seenReadKeys.push(manualAtt.key);
        }
      }
    });

    // Also include offscreen tracked chats from WhatsApp Store feed (never let a stale Store snapshot erase fresh unread alerts!)
    if (hasStoreFeed) {
      const storeFeedIsFresh = storeChatFeedCacheTs > 0 && Date.now() - storeChatFeedCacheTs < 4500;
      const canStoreClearKey = (key, currentlyOpen) => {
        if (currentlyOpen || domSeenKeys.has(key)) return true;
        if (!storeFeedIsFresh) return false;
        const existingUnread = cachedUnreadMap && cachedUnreadMap[key];
        if (existingUnread && existingUnread.updatedAt) {
          const updatedMs = Date.parse(existingUnread.updatedAt) || 0;
          if (updatedMs > storeChatFeedCacheTs) return false;
        }
        return true;
      };

      storeChatFeedCache.forEach((ch) => {
        if (!ch || (!ch.name && !ch.phone)) return;
        if (findIgnoredContactEntry(ch.name, ch.phone)) return;
        const unreadCount = Math.max(0, Number(ch.unreadCount || 0));
        const preview = sanitizePreviewText(ch.lastMsgPreview || '');
        const repliedEntry = findMarkedRepliedEntry(ch.name, ch.phone);
        const dismissedEntry = findDismissedQueueEntry(ch.name, ch.phone);
        const suppressUnread = Boolean(repliedEntry || dismissedEntry || ch.lastMsgFromMe);

        let matchedClaim = false;
        cachedClaims.forEach((claim) => {
          if (claimMatchesContact(claim, ch.name, ch.phone)) {
            matchedClaim = true;
            if (unreadByKey[claim.protocol]) return;
            const currentlyOpen =
              document.visibilityState === 'visible' &&
              activeChatContact &&
              claimMatchesContact(claim, activeChatContact.nome, activeChatContact.telefone);
            if (unreadCount > 0 && !currentlyOpen && !suppressUnread) {
              unreadByKey[claim.protocol] = { unreadCount, preview, clientName: claim.clientName };
            } else if (
              canStoreClearKey(claim.protocol, currentlyOpen) &&
              !seenReadKeys.includes(claim.protocol)
            ) {
              seenReadKeys.push(claim.protocol);
            }
          }
        });

        const manualAtt = !matchedClaim ? findManualAttendanceForContact(ch.name, ch.phone) : null;
        if (manualAtt && !unreadByKey[manualAtt.key]) {
          const currentlyOpen =
            document.visibilityState === 'visible' &&
            activeChatContact &&
            contactMatchesTarget(
              manualAtt.name,
              manualAtt.phone,
              activeChatContact.nome,
              activeChatContact.telefone
            );
          if (unreadCount > 0 && !currentlyOpen && !suppressUnread) {
            unreadByKey[manualAtt.key] = {
              unreadCount,
              preview,
              clientName: manualAtt.name || ch.name,
            };
          } else if (
            canStoreClearKey(manualAtt.key, currentlyOpen) &&
            !seenReadKeys.includes(manualAtt.key)
          ) {
            seenReadKeys.push(manualAtt.key);
          }
        }
      });
    }

    const sig = JSON.stringify({ unreadByKey, seenReadKeys });
    if (sig !== lastUnreadPayloadSignature) {
      lastUnreadPayloadSignature = sig;
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          type: 'SF_UPDATE_UNREAD_CHATS',
          unreadByKey,
          seenReadKeys,
        });
      }
    }
  }

  // Listen to typing or sending messages (footer composer + media/PDF attachment preview overlay)
  document.addEventListener(
    'input',
    (event) => {
      const target = event.target;
      if (!target || !(target instanceof Element)) return;
      const composer = target.closest(
        '#main footer [contenteditable="true"], #app [aria-label*="legenda" i][contenteditable="true"], #app [aria-label*="caption" i][contenteditable="true"]'
      );
      if (!composer) return;
      markUserTyping();
      if ((composer.textContent || '').trim().length > 0) {
        registerAutoAttendanceForActiveChat(false);
      }
    },
    true
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Enter' || event.shiftKey || event.repeat || event.isComposing) return;
      if (!event.isTrusted || isDispatchingSignedSend) return;
      const target = event.target;
      if (!target || !(target instanceof Element)) return;
      const composer = target.closest(
        '#main footer [contenteditable="true"], #app [aria-label*="legenda" i][contenteditable="true"], #app [aria-label*="caption" i][contenteditable="true"]'
      );
      if (!composer) return;

      clearUserInteractionPause();

      if (prependSignatureToComposerIfNeeded(composer)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        isDispatchingSignedSend = true;
        setTimeout(() => {
          try {
            const sendBtn =
              document.querySelector('#main footer button[data-testid="send"]') ||
              document.querySelector('#main footer [data-icon="send"]')?.closest('button') ||
              document.querySelector('#main footer [data-icon="wds-ic-send-filled"]')?.closest('button') ||
              document.querySelector('#main footer button[aria-label*="Enviar" i]') ||
              document.querySelector('#main footer button[aria-label*="Send" i]');
            if (sendBtn) {
              sendBtn.click();
            } else {
              composer.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })
              );
            }
          } finally {
            setTimeout(() => {
              isDispatchingSignedSend = false;
              composer.removeAttribute('data-sf-signed-ts');
            }, 260);
          }
        }, 65);
      }

      registerAutoAttendanceForActiveChat(true);
    },
    true
  );

  // Pre-arm Zero-Interference Audio Freeze the instant the user presses the microphone button
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isTrusted) return;
      const target = event.target;
      if (!target || !(target instanceof Element)) return;
      if (!target.closest('#main footer')) return;
      const micTrigger = target.closest(
        '[data-icon="ptt"], [data-icon="mic"], [data-icon="mic-outlined"], [data-testid="ptt-btn"], button[aria-label*="voz" i], button[aria-label*="voice" i], button[aria-label*="gravar" i], button[aria-label*="record" i], button[aria-label*="áudio" i], button[aria-label*="audio" i]'
      );
      if (micTrigger) {
        AUDIO.armMicGrace(2800);
        enterAudioFreezeMode('mic-pointerdown');
      }
    },
    true
  );

  document.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || isDispatchingSignedSend) return;
      const target = event.target;
      if (!target || !(target instanceof Element)) return;
      if (!getHeaderEl()) return;
      const sendTrigger = target.closest(
        '[data-testid="send"], [data-icon="send"], [data-icon="wds-ic-send-filled"], [data-testid="ptt-send-btn"], button[aria-label*="Enviar" i], button[aria-label*="Send" i], div[role="button"][aria-label*="Enviar" i], div[role="button"][aria-label*="Send" i]'
      );
      if (sendTrigger && !sendTrigger.closest('#side')) {
        const composer =
          WA.getComposerEl() ||
          document.querySelector('#app [aria-label*="legenda" i][contenteditable="true"]');
        const hasTextToSign = Boolean(composer && (composer.textContent || '').trim().length > 0);
        const sendingVoiceOrAudio =
          isWhatsAppAudioBusy() ||
          Boolean(sendTrigger.closest('[data-testid="ptt-send-btn"]')) ||
          !hasTextToSign;

        if (sendingVoiceOrAudio) {
          // Give WhatsApp Web a clean 1.2s main-thread window to finalize/encode/send the Opus audio blob
          markMicRecentlyStopped(1200);
          enterAudioFreezeMode('ptt-send');
          setTimeout(() => {
            if (!isWhatsAppAudioBusy()) {
              registerAutoAttendanceForActiveChat(true);
            }
          }, 1300);
          return;
        }

        clearUserInteractionPause();
        if (composer && prependSignatureToComposerIfNeeded(composer)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          isDispatchingSignedSend = true;
          setTimeout(() => {
            try {
              sendTrigger.click();
            } finally {
              setTimeout(() => {
                isDispatchingSignedSend = false;
                composer.removeAttribute('data-sf-signed-ts');
              }, 260);
            }
          }, 65);
        }
        registerAutoAttendanceForActiveChat(true);
      }
    },
    true
  );

  function loadStateAndRender() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(
      [
        'activeClaims',
        'unreadMap',
        'customLabels',
        'contactLabels',
        'contactDirectory',
        'manualAttendance',
        'waitingClientMap',
        'ignoredContactsMap',
        'markedRepliedMap',
        'dismissedQueueMap',
        'signatureConfig',
        'localNotes',
        'reminders',
        'sinistroflowUrl',
        'autoFeedUnread',
        'responseTimeThresholds',
        'attendanceNotifSound',
        'attendanceNotifVolume',
        'archiverConfig',
      ],
      (res) => {
        cachedClaims = Array.isArray(res && res.activeClaims) ? res.activeClaims : [];
        cachedUnreadMap = (res && res.unreadMap) || {};
        cachedLabels = Array.isArray(res && res.customLabels) ? res.customLabels : [];
        cachedContactLabels = (res && res.contactLabels) || {};
        if (dirPersistDirty && cachedContactDirectory && Object.keys(cachedContactDirectory).length > 0) {
          cachedContactDirectory = {
            ...((res && res.contactDirectory) || {}),
            ...cachedContactDirectory,
          };
        } else {
          cachedContactDirectory = (res && res.contactDirectory) || {};
        }
        cachedManualAttendance = (res && res.manualAttendance) || {};
        cachedWaitingClientMap = (res && res.waitingClientMap) || {};
        cachedIgnoredContactsMap = (res && res.ignoredContactsMap) || {};
        cachedMarkedRepliedMap = (res && res.markedRepliedMap) || {};
        cachedDismissedQueueMap = (res && res.dismissedQueueMap) || {};
        cachedSignatureConfig =
          res && res.signatureConfig && typeof res.signatureConfig === 'object'
            ? res.signatureConfig
            : { enabled: false, text: '', bold: true };
        cachedLocalNotes = (res && res.localNotes) || {};
        cachedReminders = Array.isArray(res && res.reminders) ? res.reminders : [];
        cachedOrigin = cleanOrigin(res && res.sinistroflowUrl);
        cachedAutoFeedUnread = res && res.autoFeedUnread === true;
        cachedRtThresholds = normalizeRtThresholds(res && res.responseTimeThresholds);
        cachedAttendanceNotifSound = normalizeAttendanceSoundId(res && res.attendanceNotifSound);
        cachedAttendanceNotifVolume = normalizeAttendanceSoundVol(res && res.attendanceNotifVolume);
        if (archiverWorker) {
          archiverWorker.applyConfig(res && res.archiverConfig);
        }
        invalidateUnifiedCache();

        renderFilterBar();
        applyChatListFilteringAndRowBadges();
        renderHeaderCluster();
        scanWhatsAppUnreadChats();
        refreshOpenKanbanSafely();
      }
    );
  }

  // Selective storage diffing: only re-render the exact UI slices affected by changed keys
  const NON_UI_STORAGE_KEYS = new Set([
    'lastSyncAt',
    'autoBackups',
    'autoBackupConfig',
    'authorizedOrigins',
    'archiverLocalPending',
    'pendingEvents',
  ]);

  function applyStorageChangesInMemory(changes) {
    if (!changes || typeof changes !== 'object') {
      return { uiTouched: false, kanbanTouched: false, headerOnly: false };
    }
    let uiTouched = false;
    let kanbanTouched = false;
    let headerOnly = false;

    if (changes.activeClaims) {
      cachedClaims = Array.isArray(changes.activeClaims.newValue) ? changes.activeClaims.newValue : [];
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.unreadMap) {
      cachedUnreadMap = changes.unreadMap.newValue || {};
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.customLabels) {
      cachedLabels = Array.isArray(changes.customLabels.newValue) ? changes.customLabels.newValue : [];
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.contactLabels) {
      cachedContactLabels = changes.contactLabels.newValue || {};
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.contactDirectory) {
      const incomingDir = changes.contactDirectory.newValue || {};
      cachedContactDirectory = dirPersistDirty
        ? { ...incomingDir, ...cachedContactDirectory }
        : incomingDir;
      uiTouched = true;
    }
    if (changes.manualAttendance) {
      cachedManualAttendance = changes.manualAttendance.newValue || {};
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.waitingClientMap) {
      cachedWaitingClientMap = changes.waitingClientMap.newValue || {};
      uiTouched = true;
    }
    if (changes.ignoredContactsMap) {
      cachedIgnoredContactsMap = changes.ignoredContactsMap.newValue || {};
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.markedRepliedMap) {
      cachedMarkedRepliedMap = changes.markedRepliedMap.newValue || {};
      uiTouched = true;
    }
    if (changes.dismissedQueueMap) {
      cachedDismissedQueueMap = changes.dismissedQueueMap.newValue || {};
      uiTouched = true;
      kanbanTouched = true;
    }
    if (changes.signatureConfig) {
      const v = changes.signatureConfig.newValue;
      cachedSignatureConfig = v && typeof v === 'object' ? v : { enabled: false, text: '', bold: true };
      headerOnly = true;
    }
    if (changes.localNotes) {
      cachedLocalNotes = changes.localNotes.newValue || {};
      headerOnly = true;
    }
    if (changes.reminders) {
      cachedReminders = Array.isArray(changes.reminders.newValue) ? changes.reminders.newValue : [];
      uiTouched = true;
    }
    if (changes.sinistroflowUrl) {
      cachedOrigin = cleanOrigin(changes.sinistroflowUrl.newValue);
    }
    if (changes.autoFeedUnread) {
      cachedAutoFeedUnread = changes.autoFeedUnread.newValue === true;
    }
    if (changes.responseTimeThresholds) {
      cachedRtThresholds = normalizeRtThresholds(changes.responseTimeThresholds.newValue);
      uiTouched = true;
    }
    if (changes.attendanceNotifSound) {
      cachedAttendanceNotifSound = normalizeAttendanceSoundId(changes.attendanceNotifSound.newValue);
    }
    if (changes.attendanceNotifVolume) {
      cachedAttendanceNotifVolume = normalizeAttendanceSoundVol(changes.attendanceNotifVolume.newValue);
    }
    if (changes.archiverConfig && archiverWorker) {
      archiverWorker.applyConfig(changes.archiverConfig.newValue);
    }
    return { uiTouched, kanbanTouched, headerOnly };
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes) return;
      const changedKeys = Object.keys(changes);
      if (changedKeys.length === 0 || changedKeys.every((k) => NON_UI_STORAGE_KEYS.has(k))) {
        return;
      }
      if (
        changedKeys.length === 1 &&
        changedKeys[0] === 'contactDirectory' &&
        Date.now() - lastSelfDirPersistTs < 4000
      ) {
        return;
      }
      if (isWhatsAppAudioBusy()) {
        pendingStorageReloadDuringAudio = true;
        enterAudioFreezeMode('storage-defer');
        return;
      }
      const impact = applyStorageChangesInMemory(changes);
      if (!impact.uiTouched && !impact.headerOnly) return;
      if (!impact.uiTouched && impact.headerOnly) {
        renderHeaderCluster();
        return;
      }
      invalidateUnifiedCache();
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      if (impact.kanbanTouched) {
        refreshOpenKanbanSafely();
      }
    });
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message) return false;
      if (message.type === 'SF_CAPTURE_ACTIVE_CHAT') {
        resolveActiveContactWithPhoneAsync().then((contact) => {
          if (contact && (contact.nome || contact.telefone)) {
            launchOpenClaim(contact.nome, contact.telefone);
          } else {
            openConfirmationPopup('', '');
          }
        });
        sendResponse({ ok: true });
        return true;
      }
      if (message.type === 'SF_OPEN_KANBAN') {
        openKanbanOverlay();
        sendResponse({ ok: true });
        return true;
      }
      if (message.type === 'SF_FOCUS_CLIENT_CHAT') {
        const targetClaim = message.protocol
          ? cachedClaims.find((c) => c.protocol === message.protocol)
          : null;
        const targetManual = message.ref && cachedManualAttendance[message.ref]
          ? cachedManualAttendance[message.ref]
          : null;
        const query =
          (targetClaim && (targetClaim.clientName || targetClaim.clientPhone)) ||
          (targetManual && (targetManual.name || targetManual.phone)) ||
          message.ref ||
          '';
        const phoneHint =
          (targetClaim && (targetClaim.normalizedPhone || targetClaim.clientPhone)) ||
          (targetManual && targetManual.phone) ||
          message.phone ||
          '';
        if (query || phoneHint) {
          searchAndOpenInWhatsApp(query, false, phoneHint);
        }
        sendResponse({ ok: true });
        return true;
      }
      if (message.type === 'SF_PLAY_ATTENDANCE_SOUND') {
        const played = playAttendanceNotificationTone(
          message.soundId || cachedAttendanceNotifSound,
          message.volume !== undefined ? message.volume : cachedAttendanceNotifVolume,
          Boolean(message.isTest)
        );
        sendResponse({ ok: played });
        return true;
      }
      if (message.type === 'SF_ARCHIVER_RUN_CATCHUP') {
        const fn = archiverWorker
          ? archiverWorker.runCatchupScan('manual')
          : Promise.resolve({ ok: false, error: 'Arquivador ainda inicializando.' });
        fn.then((res) => sendResponse(res))
          .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }
      if (message.type === 'SF_ARCHIVER_RETRY_ERRORS') {
        const fn = archiverWorker
          ? archiverWorker.retryFailedMessages(Array.isArray(message.msgIds) ? message.msgIds : [])
          : Promise.resolve({ ok: false, error: 'Arquivador ainda inicializando.' });
        fn.then((res) => sendResponse(res))
          .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }
      return false;
    });
  }

  // Passively enrich contactDirectory with real phone numbers and profile photos from WhatsApp Store & header
  let lastStoreSyncTs = 0;
  let lastSyncedActiveName = '';
  function syncActiveContactFromStore() {
    if (isWhatsAppAudioBusy()) return;
    const now = Date.now();
    const activeDom = extractActiveContact();
    const activeKey = activeDom ? (activeDom.nome || '') + '|' + (activeDom.telefone || '') : '';
    const changedChat = Boolean(activeKey && activeKey !== lastSyncedActiveName);
    if (!changedChat && now - lastStoreSyncTs < 20000) return;
    lastStoreSyncTs = now;
    lastSyncedActiveName = activeKey;

    if (activeDom && activeDom.nome && !lookupCachedAvatarUrl(activeDom.nome, activeDom.telefone, null)) {
      const headerAvatar = extractAvatarUrlFromElement(getHeaderEl());
      if (headerAvatar) {
        cacheAvatarUrl(activeDom.nome, activeDom.telefone, headerAvatar);
        saveContactDirectoryEntry(activeDom.nome, activeDom.telefone, { avatarUrl: headerAvatar }, true);
      }
    }
    requestWaStore('GET_ACTIVE_CHAT', {}, 1200).then((res) => {
      if (isWhatsAppAudioBusy()) return;
      if (!res || !res.ok || !res.chat || res.chat.isGroup) return;
      const phone = res.chat.phone ? formatPhoneDisplay(res.chat.phone) || res.chat.phone : '';
      const name = res.chat.name || (activeDom ? activeDom.nome : '');
      const avatar = res.chat.avatarUrl || '';
      if (avatar && (name || phone) && !lookupCachedAvatarUrl(name, phone, null)) {
        cacheAvatarUrl(name, phone, avatar);
      }
      if ((phone || avatar) && name && !isInvalidContactText(name)) {
        saveContactDirectoryEntry(name, phone, avatar ? { avatarUrl: avatar } : undefined, true);
      }
    });
  }

  // Reconcile individual chats directly from WhatsApp Store (ultra-fast pre-sorted slice + zero-audio-stutter)
  function syncChatFeedFromStore(reason) {
    if (isWhatsAppAudioBusy()) return;
    const now = Date.now();
    const minGap =
      reason === 'visibility' || reason === 'bridge-ready' || reason === 'toggle-enabled'
        ? 3000
        : 12000;
    if (now - lastStoreFeedSyncTs < minGap) return;
    lastStoreFeedSyncTs = now;

    requestWaStore('GET_CHAT_FEED', { limit: 120 }, 4000).then((res) => {
      if (isWhatsAppAudioBusy()) return;
      if (!res || !res.ok || !Array.isArray(res.chats) || res.chats.length === 0) return;
      storeChatFeedCache = res.chats;
      storeChatFeedCacheTs = Date.now();

      const autoEnrollBatch = [];
      let trackedUnreadOnReopen = 0;

      res.chats.forEach((ch) => {
        if (!ch || (!ch.name && !ch.phone)) return;
        const phone = ch.phone ? (formatPhoneDisplay(ch.phone) || ch.phone) : '';
        const name = ch.name || phone;
        if (isInvalidContactText(name) && !phone) return;
        if (findIgnoredContactEntry(name, phone)) return;

        const lastMsgMs = ch.lastMsgTimeSec > 0 ? ch.lastMsgTimeSec * 1000 : 0;
        const unread = Math.max(0, Number(ch.unreadCount || 0));
        const fromMe = Boolean(ch.lastMsgFromMe);
        const cleanPrev = sanitizePreviewText(ch.lastMsgPreview || '');
        const timeStr = formatShortTimeFromSec(ch.lastMsgTimeSec);

        // Auto-wake Respondido / Voltar p/ Novo / Aguardando ONLY if a truly NEW incoming message arrived
        // AFTER Respondido/Dismissed was clicked (never wake on old unread messages from earlier days!)
        const repliedEntry = findMarkedRepliedEntry(name, phone);
        if (repliedEntry) {
          const markedMs = Number(
            repliedEntry.markedAtMs ||
              (repliedEntry.markedAt ? Date.parse(repliedEntry.markedAt) : 0) ||
              0
          );
          const snapLastMsgMs = Number(repliedEntry.snapshotLastMsgMs || 0);
          const newerIncoming =
            !fromMe &&
            ((lastMsgMs > 0 &&
              markedMs > 0 &&
              lastMsgMs > markedMs + 2000 &&
              (!snapLastMsgMs || lastMsgMs > snapLastMsgMs + 1000)) ||
              (unread > Number(repliedEntry.snapshotUnread || 0) &&
                (!lastMsgMs || !markedMs || lastMsgMs > markedMs - 60000)));
          if (newerIncoming) {
            clearMarkedRepliedForContact(name, phone);
          }
        }

        const dismissedEntry = findDismissedQueueEntry(name, phone);
        if (dismissedEntry) {
          const dismissedMs = Number(
            dismissedEntry.markedAtMs ||
              (dismissedEntry.dismissedAt ? Date.parse(dismissedEntry.dismissedAt) : 0) ||
              0
          );
          const snapLastMsgMs = Number(dismissedEntry.snapshotLastMsgMs || 0);
          const newerIncoming =
            !fromMe &&
            ((lastMsgMs > 0 &&
              dismissedMs > 0 &&
              lastMsgMs > dismissedMs + 2000 &&
              (!snapLastMsgMs || lastMsgMs > snapLastMsgMs + 1000)) ||
              (unread > Number(dismissedEntry.snapshotUnread || 0) &&
                (!lastMsgMs || !dismissedMs || lastMsgMs > dismissedMs - 60000)));
          if (newerIncoming) {
            clearDismissedQueueForContact(name, phone);
          }
        }

        const isTracked = isContactAlreadyTrackedInAttendance(name, phone);
        if (isTracked) {
          if (unread > 0 && !fromMe) trackedUnreadOnReopen++;
          const dirExisting = findDirectoryEntryForContact(name, phone);
          const isSuppressed = Boolean(findMarkedRepliedEntry(name, phone) || findDismissedQueueEntry(name, phone));
          const timerState = resolveResponseTimerState(dirExisting, {
            source: 'store',
            isFromMe: fromMe,
            unreadCount: unread,
            preview: cleanPrev,
            timeText: timeStr,
            exactTimeMs: lastMsgMs,
            suppressed: isSuppressed,
          });
          if (timerState.lastMessageFromMe) {
            clearContactUnreadLocallyAndNotify(name, phone);
          }
          saveContactDirectoryEntry(
            name,
            phone,
            {
              avatarUrl: ch.avatarUrl || undefined,
              lastMessagePreview: cleanPrev || undefined,
              lastMessageTime: timeStr || undefined,
              ...timerState,
            },
            true
          );
        } else if (cachedAutoFeedUnread && unread > 0 && !fromMe && !ch.archived) {
          autoEnrollBatch.push({
            name,
            phone,
            avatarUrl: ch.avatarUrl || '',
            lastMsgTimeSec: ch.lastMsgTimeSec,
            lastMsgPreview: cleanPrev,
            lastMsgFromMe: false,
            unreadCount: unread,
          });
        }
      });

      if (autoEnrollBatch.length > 0) {
        enrollContactsIntoAttendance(autoEnrollBatch, 'auto-feed');
      }

      invalidateUnifiedCache();
      if (!document.hidden && !isWhatsAppAudioBusy()) {
        renderFilterBar();
        applyChatListFilteringAndRowBadges();
      }
      if (!isWhatsAppAudioBusy()) {
        scanWhatsAppUnreadChats();
      }

      if (!hasShownReopenSummary) {
        hasShownReopenSummary = true;
        const pendingOutside = countPendingUnreadFeedChats();
        if (trackedUnreadOnReopen > 0 || pendingOutside > 0) {
          const parts = [];
          if (trackedUnreadOnReopen > 0) {
            parts.push(trackedUnreadOnReopen + ' em atendimento com nova msg');
          }
          if (pendingOutside > 0) {
            parts.push(pendingOutside + ' não lida(s) em Alimentar fila');
          }
          showToast('Sincronizado ao abrir: ' + parts.join(' · '));
        }
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !isWhatsAppAudioBusy()) {
      scopedObserver.refreshTargets();
      invalidateUnifiedCache();
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      scanWhatsAppUnreadChats();
      syncChatFeedFromStore('visibility');
    }
  });
  window.addEventListener('focus', () => {
    if (!isWhatsAppAudioBusy()) {
      scanWhatsAppUnreadChats();
      syncChatFeedFromStore('visibility');
    }
  });

  // Immediately enter Zero-Interference Audio Freeze when any <audio> begins playing
  document.addEventListener(
    'play',
    (e) => {
      if (e && e.target && e.target.tagName === 'AUDIO') {
        enterAudioFreezeMode('audio-play');
      }
    },
    true
  );

  // Run one smooth catch-up pass after an audio note pauses or finishes
  let audioCatchupTimer = null;
  const onAudioStop = (e) => {
    if (!e || !e.target || e.target.tagName !== 'AUDIO') return;
    if (audioCatchupTimer) clearTimeout(audioCatchupTimer);
    audioCatchupTimer = setTimeout(() => {
      audioCatchupTimer = null;
      if (!isWhatsAppAudioBusy()) {
        exitAudioFreezeMode();
      }
    }, 450);
  };
  document.addEventListener('pause', onAudioStop, true);
  document.addEventListener('ended', onAudioStop, true);

  function isIgnoredMutationTarget(node) {
    if (!node) return true;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || !el.closest) return true;
    if (
      el.closest(
        '#sf-filter-bar, #sf-crm-list-panel, #sf-whatsapp-header-cluster, #sf-kanban-overlay, .sf-modal-backdrop, .sf-row-badges, .sf-toast'
      )
    ) {
      return true;
    }
    if (
      el.tagName === 'AUDIO' ||
      el.tagName === 'CANVAS' ||
      el.tagName === 'PROGRESS' ||
      el.closest('#main footer, audio, [role="slider"], [data-testid*="audio"], [data-testid*="ptt"]')
    ) {
      return true;
    }
    return false;
  }

  // Focused MutationObserver (observes ONLY #pane-side and #main — never whole document.body)
  let domPassTimer = null;
  let lastUnreadScanTs = 0;

  const scheduleDomPass = () => {
    if (isWhatsAppAudioBusy()) {
      enterAudioFreezeMode('dom-pass-defer');
      return;
    }
    if (domPassTimer) return;
    domPassTimer = setTimeout(() => {
      domPassTimer = null;
      if (isWhatsAppAudioBusy()) {
        enterAudioFreezeMode('dom-pass-exec');
        return;
      }
      if (isUserActivelyInteracting()) {
        pendingSmoothRefresh = true;
        scheduleSmoothFlush(500);
        return;
      }
      if (!document.getElementById(FILTER_BAR_ID)) {
        lastFilterBarSignature = '';
        lastFilterBarStructSignature = '';
        renderFilterBar();
      }
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      syncActiveContactFromStore();
      const now = Date.now();
      if (now - lastUnreadScanTs >= 3000) {
        lastUnreadScanTs = now;
        scanWhatsAppUnreadChats();
      }
    }, 700);
  };

  const scopedObserver = WA.createScopedObserverManager({
    onRelevantMutation: scheduleDomPass,
    isAudioBusy: isWhatsAppAudioBusy,
    onAudioBailout: enterAudioFreezeMode,
    isIgnoredTarget: isIgnoredMutationTarget,
  });

  function attachDomObserver() {
    scopedObserver.attach();
  }

  function detachDomObserver() {
    scopedObserver.detach();
  }

  function scheduleAudioFreezeCheck() {
    if (audioFreezeWatchdog) return;
    audioFreezeWatchdog = setInterval(() => {
      if (!isWhatsAppAudioBusy()) {
        exitAudioFreezeMode();
      }
    }, 750);
  }

  function enterAudioFreezeMode() {
    detachDomObserver();
    if (domPassTimer) {
      clearTimeout(domPassTimer);
      domPassTimer = null;
    }
    if (smoothRefreshTimer) {
      clearTimeout(smoothRefreshTimer);
      smoothRefreshTimer = null;
    }
    if (smoothRafId) {
      cancelAnimationFrame(smoothRafId);
      smoothRafId = 0;
    }
    if (avatarHydrateTimer) {
      clearTimeout(avatarHydrateTimer);
      avatarHydrateTimer = null;
    }
    if (dirPersistTimer) {
      clearTimeout(dirPersistTimer);
      dirPersistTimer = null;
      dirPersistDirtyDuringAudio = true;
    }
    audioFreezeActive = true;
    scheduleAudioFreezeCheck();
  }

  function exitAudioFreezeMode() {
    if (isWhatsAppAudioBusy()) return;
    audioFreezeActive = false;
    if (audioFreezeWatchdog) {
      clearInterval(audioFreezeWatchdog);
      audioFreezeWatchdog = null;
    }
    attachDomObserver();

    if (dirPersistDirtyDuringAudio) {
      dirPersistDirtyDuringAudio = false;
      schedulePersistDirectory();
    }

    if (pendingStorageReloadDuringAudio) {
      pendingStorageReloadDuringAudio = false;
      loadStateAndRender();
      return;
    }

    if (!document.hidden && !isUserActivelyInteracting()) {
      invalidateUnifiedCache();
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
    }
  }

  attachDomObserver();

  // Visibility-aware periodic reconciliation: sleeps completely when WhatsApp Web tab is hidden
  const mainPollInterval = setInterval(() => {
    if (document.hidden) return;
    if (isWhatsAppAudioBusy()) {
      enterAudioFreezeMode('interval-guard');
      return;
    }
    if (!isUserActivelyInteracting()) {
      invalidateUnifiedCache();
      renderFilterBar();
      applyChatListFilteringAndRowBadges();
      renderHeaderCluster();
      syncActiveContactFromStore();
    }
    scanWhatsAppUnreadChats();
    syncChatFeedFromStore('interval');
  }, 8000);

  // Instantiate modular Arquivador Automático WhatsApp worker (LRU bounded + 512 KB chunked)
  archiverWorker = ARCHIVER_FACTORY.createArchiverWorker({
    requestWaStore,
    isWhatsAppAudioBusy,
    isContactIgnored: (name, phone) => Boolean(findIgnoredContactEntry(name, phone)),
    extractActiveContact,
  });
  archiverWorker.startActiveChatWatcher();

  // Clean lifecycle teardown on tab unload / navigation
  window.addEventListener('pagehide', () => {
    clearInterval(mainPollInterval);
    if (audioFreezeWatchdog) clearInterval(audioFreezeWatchdog);
    if (domPassTimer) clearTimeout(domPassTimer);
    if (audioCatchupTimer) clearTimeout(audioCatchupTimer);
    scopedObserver.detach();
    if (archiverWorker) archiverWorker.dispose();
  });

  // Expose lightweight runtime diagnostics handle
  window.__SF_EXT__ = {
    version: C.EXTENSION_VERSION,
    getSelectorHealth: () => WA.getSelectorHealth(),
    getObserverTargets: () => scopedObserver.getBoundTargets(),
    getDiagnostics: () => ({
      main: diag.list(),
      dom: WA.diag.list(),
      caches: {
        avatars: avatarRuntimeCache.size,
        failedAvatars: failedAvatarUrls.size,
        cooldowns: avatarLookupCooldown.size,
      },
    }),
  };

  setTimeout(() => syncChatFeedFromStore('boot-1'), 3500);
  setTimeout(() => syncChatFeedFromStore('boot-2'), 15000);
  archiverWorker.scheduleCatchup('boot-1', 14000);

  loadStateAndRender();
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
    chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' });
  }
})();`;

  const waPageBridgeJs = `(function () {
  if (window.__SF_WA_BRIDGE_LOADED__) return;
  window.__SF_WA_BRIDGE_LOADED__ = true;

  const CHANNEL = 'SINISTROFLOW_WA_BRIDGE';

  // Passive native microphone tracker (0ms audio overhead — never alters constraints or audio stream)
  const liveAudioTracks = new Set();
  let pendingMicRequests = 0;
  let lastReportedMicActive = false;

  function pruneDeadAudioTracks() {
    liveAudioTracks.forEach((t) => {
      if (!t || t.readyState !== 'live') {
        liveAudioTracks.delete(t);
      }
    });
  }

  function isMicActiveInPage() {
    pruneDeadAudioTracks();
    return pendingMicRequests > 0 || liveAudioTracks.size > 0;
  }

  function syncMicActiveFlag() {
    const active = isMicActiveInPage();
    try {
      if (document.documentElement) {
        if (active) {
          document.documentElement.setAttribute('data-sf-mic-active', '1');
        } else {
          document.documentElement.removeAttribute('data-sf-mic-active');
        }
      }
    } catch {
      // ignore
    }
    if (active !== lastReportedMicActive) {
      lastReportedMicActive = active;
      try {
        window.postMessage(
          { channel: CHANNEL, direction: 'to-content', type: 'MIC_STATE', active },
          window.location.origin
        );
      } catch {
        // ignore
      }
    }
  }

  function installPassiveMicObserver() {
    try {
      const md = navigator && navigator.mediaDevices;
      if (!md || typeof md.getUserMedia !== 'function' || md.__sfMicObserved) return;
      const origGetUserMedia = md.getUserMedia;
      md.__sfMicObserved = true;
      md.getUserMedia = function sfObservedGetUserMedia(constraints) {
        const wantsAudio = Boolean(constraints && constraints.audio);
        if (wantsAudio) {
          pendingMicRequests++;
          syncMicActiveFlag();
        }
        let origPromise;
        try {
          origPromise = origGetUserMedia.apply(this, arguments);
        } catch (err) {
          if (wantsAudio) {
            pendingMicRequests = Math.max(0, pendingMicRequests - 1);
            syncMicActiveFlag();
          }
          throw err;
        }
        if (wantsAudio && origPromise && typeof origPromise.then === 'function') {
          origPromise.then(
            (stream) => {
              pendingMicRequests = Math.max(0, pendingMicRequests - 1);
              try {
                const tracks = stream && typeof stream.getAudioTracks === 'function' ? stream.getAudioTracks() : [];
                tracks.forEach((track) => {
                  if (!track || track.readyState !== 'live') return;
                  liveAudioTracks.add(track);
                  const onTrackDone = () => {
                    liveAudioTracks.delete(track);
                    syncMicActiveFlag();
                  };
                  try {
                    track.addEventListener('ended', onTrackDone, { once: true });
                  } catch {
                    // ignore
                  }
                  if (typeof track.stop === 'function' && !track.__sfStopWrapped) {
                    const origStop = track.stop;
                    track.__sfStopWrapped = true;
                    track.stop = function () {
                      try {
                        return origStop.apply(this, arguments);
                      } finally {
                        onTrackDone();
                      }
                    };
                  }
                });
              } catch {
                // ignore
              }
              syncMicActiveFlag();
            },
            () => {
              pendingMicRequests = Math.max(0, pendingMicRequests - 1);
              syncMicActiveFlag();
            }
          );
        }
        return origPromise;
      };
    } catch {
      // Non-fatal fallback: DOM #main footer detector still protects recording
    }
  }
  installPassiveMicObserver();

  const storeCache = {
    loader: 'none',
    Cmd: null,
    ChatCollection: null,
    ContactCollection: null,
    ProfilePicThumbCollection: null,
    LidPnCache: null,
    WidFactory: null,
    FindChatAction: null,
    WidToJid: null,
    MsgCollection: null,
    DownloadManager: null,
    DownloadMediaAction: null,
    LoadEarlierMsgs: null,
  };

  function safeRequire(moduleName) {
    try {
      if (typeof window.require === 'function') {
        return window.require(moduleName);
      }
    } catch {
      // Module not present in this WA build
    }
    return null;
  }

  function hydrateFromCometRequire() {
    if (typeof window.require !== 'function') return false;
    const cmdMod = safeRequire('WAWebCmd');
    const chatMod = safeRequire('WAWebChatCollection');
    const contactMod = safeRequire('WAWebContactCollection');
    const picMod = safeRequire('WAWebProfilePicThumbCollection');
    const lidMod = safeRequire('WAWebApiContact') || safeRequire('WAWebLidPnCache');
    const widMod = safeRequire('WAWebWidFactory');
    const findChatMod = safeRequire('WAWebFindChatAction');
    const widToJidMod = safeRequire('WAWebWidToJid');
    const msgMod = safeRequire('WAWebMsgCollection');
    const dlMod = safeRequire('WAWebDownloadManager') || safeRequire('WAWebMediaDownloadManager');
    const dlActionMod =
      safeRequire('WAWebDownloadMedia') ||
      safeRequire('WAWebMediaDownload') ||
      safeRequire('WAWebMsgDownloadMedia');
    const loadEarlierMod =
      safeRequire('WAWebChatLoadMessages') ||
      safeRequire('WAWebConversationMsgs') ||
      safeRequire('WAWebLoadEarlierMsgs');

    if (cmdMod && (cmdMod.Cmd || cmdMod.default || cmdMod.openChatBottom)) {
      storeCache.Cmd = cmdMod.Cmd || cmdMod.default || cmdMod;
    }
    if (chatMod && (chatMod.ChatCollection || chatMod.default)) {
      storeCache.ChatCollection = chatMod.ChatCollection || chatMod.default;
    }
    if (contactMod && (contactMod.ContactCollection || contactMod.default)) {
      storeCache.ContactCollection = contactMod.ContactCollection || contactMod.default;
    }
    if (picMod && (picMod.ProfilePicThumbCollection || picMod.default)) {
      storeCache.ProfilePicThumbCollection = picMod.ProfilePicThumbCollection || picMod.default;
    }
    if (lidMod && (lidMod.getPhoneNumber || lidMod.getCurrentLid || lidMod.getPhoneNumberForLid)) {
      storeCache.LidPnCache = lidMod;
    }
    if (widMod && (widMod.createWid || widMod.createUserWid)) {
      storeCache.WidFactory = widMod;
    }
    if (findChatMod && (findChatMod.findOrCreateLatestChat || findChatMod.findChat)) {
      storeCache.FindChatAction = findChatMod;
    }
    if (widToJidMod) {
      storeCache.WidToJid = widToJidMod;
    }
    if (msgMod && (msgMod.MsgCollection || msgMod.default)) {
      storeCache.MsgCollection = msgMod.MsgCollection || msgMod.default;
    }
    if (dlMod && (dlMod.downloadManager || dlMod.default || typeof dlMod.downloadAndMaybeDecrypt === 'function')) {
      storeCache.DownloadManager = dlMod.downloadManager || dlMod.default || dlMod;
    }
    if (dlActionMod && (typeof dlActionMod.downloadMedia === 'function' || typeof dlActionMod.default === 'function')) {
      storeCache.DownloadMediaAction = dlActionMod.downloadMedia || dlActionMod.default;
    }
    if (loadEarlierMod && typeof loadEarlierMod.loadEarlierMsgs === 'function') {
      storeCache.LoadEarlierMsgs = loadEarlierMod;
    }

    if (storeCache.Cmd || storeCache.ChatCollection) {
      storeCache.loader = 'comet';
      return true;
    }
    return false;
  }

  function hydrateFromWebpack() {
    try {
      const chunkArr = window.webpackChunkwhatsapp_web_client;
      if (!Array.isArray(chunkArr)) return false;

      let wpRequire = null;
      const probeId = 'sf_wa_probe_' + Date.now();
      chunkArr.push([
        [probeId],
        {},
        (req) => {
          wpRequire = req;
        },
      ]);

      if (!wpRequire || !wpRequire.c) return false;
      const modules = Object.values(wpRequire.c);

      for (let i = 0; i < modules.length; i++) {
        const mod = modules[i];
        const exp = mod && mod.exports;
        if (!exp || (typeof exp !== 'object' && typeof exp !== 'function')) continue;

        const candidates = [exp, exp.default].filter(Boolean);
        for (let j = 0; j < candidates.length; j++) {
          const c = candidates[j];
          if (!c || typeof c !== 'object') continue;

          if (!storeCache.Cmd && c.Cmd && typeof c.Cmd.openChatBottom === 'function') {
            storeCache.Cmd = c.Cmd;
          } else if (!storeCache.Cmd && typeof c.openChatBottom === 'function' && typeof c.openChatAt === 'function') {
            storeCache.Cmd = c;
          }

          if (
            !storeCache.ChatCollection &&
            c.ChatCollection &&
            typeof c.ChatCollection.getModelsArray === 'function'
          ) {
            storeCache.ChatCollection = c.ChatCollection;
          } else if (
            !storeCache.ChatCollection &&
            typeof c.getModelsArray === 'function' &&
            typeof c.getActive === 'function'
          ) {
            storeCache.ChatCollection = c;
          }

          if (
            !storeCache.ContactCollection &&
            c.ContactCollection &&
            typeof c.ContactCollection.getModelsArray === 'function'
          ) {
            storeCache.ContactCollection = c.ContactCollection;
          }

          if (!storeCache.WidFactory && typeof c.createWid === 'function') {
            storeCache.WidFactory = c;
          }

          if (!storeCache.FindChatAction && typeof c.findOrCreateLatestChat === 'function') {
            storeCache.FindChatAction = c;
          }

          if (
            !storeCache.ProfilePicThumbCollection &&
            c.ProfilePicThumbCollection &&
            typeof c.ProfilePicThumbCollection.get === 'function'
          ) {
            storeCache.ProfilePicThumbCollection = c.ProfilePicThumbCollection;
          }

          if (
            !storeCache.MsgCollection &&
            c.MsgCollection &&
            typeof c.MsgCollection.get === 'function'
          ) {
            storeCache.MsgCollection = c.MsgCollection;
          }

          if (
            !storeCache.DownloadManager &&
            typeof c.downloadAndMaybeDecrypt === 'function'
          ) {
            storeCache.DownloadManager = c;
          } else if (
            !storeCache.DownloadManager &&
            c.downloadManager &&
            typeof c.downloadManager.downloadAndMaybeDecrypt === 'function'
          ) {
            storeCache.DownloadManager = c.downloadManager;
          }

          if (
            !storeCache.LoadEarlierMsgs &&
            typeof c.loadEarlierMsgs === 'function'
          ) {
            storeCache.LoadEarlierMsgs = c;
          }
        }
      }

      if (storeCache.Cmd || storeCache.ChatCollection) {
        storeCache.loader = 'webpack';
        return true;
      }
    } catch {
      // Ignore webpack scan errors on Comet builds
    }
    return false;
  }

  function hydrateFromGlobalStore() {
    const st = window.Store;
    if (!st || typeof st !== 'object') return false;
    if (!storeCache.Cmd && st.Cmd) storeCache.Cmd = st.Cmd;
    if (!storeCache.ChatCollection && st.Chat) storeCache.ChatCollection = st.Chat;
    if (!storeCache.ContactCollection && st.Contact) storeCache.ContactCollection = st.Contact;
    if (!storeCache.ProfilePicThumbCollection && st.ProfilePicThumb) {
      storeCache.ProfilePicThumbCollection = st.ProfilePicThumb;
    }
    if (!storeCache.WidFactory && st.WidFactory) storeCache.WidFactory = st.WidFactory;
    if (!storeCache.FindChatAction && st.FindChat) storeCache.FindChatAction = st.FindChat;
    if (!storeCache.MsgCollection && st.Msg) storeCache.MsgCollection = st.Msg;
    if (!storeCache.DownloadManager && st.DownloadManager) storeCache.DownloadManager = st.DownloadManager;
    if (!storeCache.LoadEarlierMsgs && st.ConversationMsgs) storeCache.LoadEarlierMsgs = st.ConversationMsgs;
    if (storeCache.Cmd || storeCache.ChatCollection) {
      storeCache.loader = 'store';
      return true;
    }
    return false;
  }

  function ensureStoreHydrated() {
    if (storeCache.Cmd && storeCache.ChatCollection) return true;
    hydrateFromCometRequire();
    if (!storeCache.Cmd || !storeCache.ChatCollection) hydrateFromWebpack();
    if (!storeCache.Cmd || !storeCache.ChatCollection) hydrateFromGlobalStore();
    return Boolean(storeCache.Cmd || storeCache.ChatCollection);
  }

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\\s]/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
  }

  function normalizeDigits(raw) {
    const d = String(raw || '').replace(/\\D/g, '');
    return d.length > 11 && d.startsWith('55') ? d.slice(2) : d;
  }

  function phonesEquivalent(a, b) {
    const da = normalizeDigits(a);
    const db = normalizeDigits(b);
    if (!da || !db || da.length < 8 || db.length < 8) return false;
    if (da === db) return true;
    if (da.length >= 10 && db.length >= 10) {
      return da.slice(0, 2) === db.slice(0, 2) && da.slice(-8) === db.slice(-8);
    }
    return da.slice(-8) === db.slice(-8);
  }

  function extractWidString(idObj) {
    if (!idObj) return '';
    if (typeof idObj === 'string') return idObj;
    if (typeof idObj._serialized === 'string') return idObj._serialized;
    if (typeof idObj.toString === 'function') {
      const s = idObj.toString();
      if (s && s !== '[object Object]') return s;
    }
    if (idObj.user && idObj.server) return idObj.user + '@' + idObj.server;
    return '';
  }

  function extractRealPhoneFromChat(chat) {
    if (!chat) return '';
    try {
      const idObj = chat.id;
      const server = idObj && idObj.server ? String(idObj.server) : '';
      if (server === 'c.us' && idObj.user) {
        return String(idObj.user).replace(/\\D/g, '');
      }
      const contact = chat.contact;
      if (contact) {
        if (contact.phoneNumber) {
          const pn = extractWidString(contact.phoneNumber).split('@')[0].replace(/\\D/g, '');
          if (pn.length >= 8) return pn;
        }
        if (contact.userid) {
          const uid = String(contact.userid).replace(/\\D/g, '');
          if (uid.length >= 8) return uid;
        }
        if (contact.id && contact.id.server === 'c.us' && contact.id.user) {
          return String(contact.id.user).replace(/\\D/g, '');
        }
      }
      if (storeCache.LidPnCache && idObj) {
        const lidResolver =
          storeCache.LidPnCache.getPhoneNumber || storeCache.LidPnCache.getPhoneNumberForLid;
        if (typeof lidResolver === 'function') {
          const pnObj = lidResolver(idObj);
          const pnStr = extractWidString(pnObj).split('@')[0].replace(/\\D/g, '');
          if (pnStr.length >= 8) return pnStr;
        }
      }
      if (storeCache.WidToJid && typeof storeCache.WidToJid.toUserJid === 'function' && idObj) {
        const jid = String(storeCache.WidToJid.toUserJid(idObj) || '');
        if (jid.includes('@s.whatsapp.net') || jid.includes('@c.us')) {
          const d = jid.split('@')[0].replace(/\\D/g, '');
          if (d.length >= 8) return d;
        }
      }
    } catch {
      // Ignore property read errors
    }
    return '';
  }

  function pickValidPicUrl(thumb) {
    if (!thumb || typeof thumb !== 'object') return '';
    const candidates = [thumb.eurl, thumb.imgFull, thumb.img, thumb.url];
    for (let i = 0; i < candidates.length; i++) {
      const u = String(candidates[i] || '').trim();
      if (u && (u.startsWith('https://') || u.startsWith('http://') || u.startsWith('blob:'))) {
        return u;
      }
    }
    return '';
  }

  function extractAvatarUrlFromChat(chat) {
    if (!chat) return '';
    try {
      const c = chat.contact;
      const direct =
        pickValidPicUrl(c && c.profilePicThumb) ||
        pickValidPicUrl(chat.profilePicThumb);
      if (direct) return direct;

      if (
        storeCache.ProfilePicThumbCollection &&
        typeof storeCache.ProfilePicThumbCollection.get === 'function'
      ) {
        const byChatId = chat.id && storeCache.ProfilePicThumbCollection.get(chat.id);
        const u1 = pickValidPicUrl(byChatId);
        if (u1) return u1;
        if (c && c.id) {
          const byContactId = storeCache.ProfilePicThumbCollection.get(c.id);
          const u2 = pickValidPicUrl(byContactId);
          if (u2) return u2;
        }
      }
    } catch {
      // Ignore pic lookup errors
    }
    return '';
  }

  function extractNameFromChat(chat) {
    if (!chat) return '';
    const c = chat.contact || {};
    return String(
      chat.formattedTitle ||
        chat.name ||
        c.name ||
        c.verifiedName ||
        c.pushname ||
        c.shortName ||
        ''
    ).trim();
  }

  function isGroupChatModel(chat) {
    if (!chat) return false;
    if (chat.isGroup === true) return true;
    const jid = extractWidString(chat.id);
    return jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter');
  }

  function serializeChatModel(chat) {
    if (!chat) return null;
    return {
      jid: extractWidString(chat.id),
      phone: extractRealPhoneFromChat(chat),
      name: extractNameFromChat(chat),
      avatarUrl: extractAvatarUrlFromChat(chat),
      isGroup: isGroupChatModel(chat),
      unreadCount: Number(chat.unreadCount || 0),
    };
  }

  function getAllChatModels() {
    if (!storeCache.ChatCollection) return [];
    if (typeof storeCache.ChatCollection.getModelsArray === 'function') {
      return storeCache.ChatCollection.getModelsArray() || [];
    }
    if (Array.isArray(storeCache.ChatCollection._models)) {
      return storeCache.ChatCollection._models;
    }
    return [];
  }

  function getActiveChatModel() {
    if (!storeCache.ChatCollection) return null;
    if (typeof storeCache.ChatCollection.getActive === 'function') {
      const act = storeCache.ChatCollection.getActive();
      if (act) return act;
    }
    const list = getAllChatModels();
    return list.find((c) => c && c.active) || null;
  }

  function findChatModelByCriteria(criteria) {
    const targetJid = String((criteria && criteria.jid) || '').trim();
    const targetPhone = String((criteria && criteria.phone) || '').replace(/\\D/g, '');
    const targetName = normalizeText((criteria && criteria.name) || '');

    const models = getAllChatModels();

    // 1. Exact JID match
    if (targetJid) {
      if (typeof storeCache.ChatCollection.get === 'function') {
        const direct = storeCache.ChatCollection.get(targetJid);
        if (direct) return direct;
      }
      const byJid = models.find((c) => extractWidString(c && c.id) === targetJid);
      if (byJid) return byJid;
    }

    // 2. Phone match (handles 9th digit & @lid->phoneNumber)
    if (targetPhone.length >= 8) {
      const byPhone = models.find((c) => {
        if (!c || isGroupChatModel(c)) return false;
        const p = extractRealPhoneFromChat(c);
        return p && phonesEquivalent(p, targetPhone);
      });
      if (byPhone) return byPhone;
    }

    // 3. Exact or strong name match on individual chats
    if (targetName.length >= 2) {
      const exact = models.find((c) => {
        if (!c || isGroupChatModel(c)) return false;
        const cn = normalizeText(extractNameFromChat(c));
        return cn && cn === targetName;
      });
      if (exact) return exact;

      const partial = models.find((c) => {
        if (!c || isGroupChatModel(c)) return false;
        const cn = normalizeText(extractNameFromChat(c));
        return cn && (cn.includes(targetName) || targetName.includes(cn));
      });
      if (partial) return partial;
    }

    return null;
  }

  async function openChatModelInStore(chat) {
    if (!chat || !storeCache.Cmd) return false;
    const cmd = storeCache.Cmd;

    // WhatsApp Web 2.3000+ uses openChatBottom({ chat }) or openChatAt({ chat })
    if (typeof cmd.openChatBottom === 'function') {
      try {
        await cmd.openChatBottom({ chat });
        return true;
      } catch {
        try {
          await cmd.openChatBottom(chat);
          return true;
        } catch {
          // try openChatAt next
        }
      }
    }

    if (typeof cmd.openChatAt === 'function') {
      try {
        await cmd.openChatAt({ chat });
        return true;
      } catch {
        try {
          await cmd.openChatAt(chat);
          return true;
        } catch {
          // failed
        }
      }
    }

    if (typeof cmd.openChatFromUnread === 'function') {
      try {
        await cmd.openChatFromUnread(chat);
        return true;
      } catch {
        // failed
      }
    }

    return false;
  }

  async function handleOpenChat(payload) {
    ensureStoreHydrated();
    if (!storeCache.Cmd) {
      return { ok: false, error: 'Cmd indisponível no WhatsApp Web.' };
    }

    let chat = findChatModelByCriteria(payload || {});

    // If not in ChatCollection yet and we have a phone number, resolve/create Wid & chat
    const cleanPhone = String((payload && payload.phone) || '').replace(/\\D/g, '');
    if (!chat && cleanPhone.length >= 10 && storeCache.WidFactory) {
      const waDigits =
        cleanPhone.length === 10 || cleanPhone.length === 11 ? '55' + cleanPhone : cleanPhone;
      const widStr = waDigits + '@c.us';
      let wid = null;
      try {
        if (typeof storeCache.WidFactory.createWid === 'function') {
          wid = storeCache.WidFactory.createWid(widStr);
        } else if (typeof storeCache.WidFactory.createUserWid === 'function') {
          wid = storeCache.WidFactory.createUserWid(waDigits);
        }
      } catch {
        wid = null;
      }

      if (wid) {
        if (
          storeCache.FindChatAction &&
          typeof storeCache.FindChatAction.findOrCreateLatestChat === 'function'
        ) {
          try {
            const res = await storeCache.FindChatAction.findOrCreateLatestChat(wid);
            chat = (res && res.chat) || res || null;
          } catch {
            // fallback to ChatCollection.find
          }
        }
        if (!chat && storeCache.ChatCollection && typeof storeCache.ChatCollection.find === 'function') {
          try {
            chat = await storeCache.ChatCollection.find(wid);
          } catch {
            // not found
          }
        }
      }
    }

    if (!chat) {
      return { ok: false, error: 'Conversa não localizada no Store.' };
    }

    const opened = await openChatModelInStore(chat);
    if (!opened) {
      return { ok: false, error: 'Falha ao invocar Cmd.openChatBottom.' };
    }

    return {
      ok: true,
      method: 'store-' + storeCache.loader,
      chat: serializeChatModel(chat),
    };
  }

  function handleResolveContact(payload) {
    ensureStoreHydrated();
    const chat = findChatModelByCriteria(payload || {});
    if (chat) {
      return { ok: true, chat: serializeChatModel(chat) };
    }

    // Also inspect ContactCollection if available
    if (
      storeCache.ContactCollection &&
      typeof storeCache.ContactCollection.getModelsArray === 'function'
    ) {
      const targetName = normalizeText((payload && payload.name) || '');
      const targetPhone = String((payload && payload.phone) || '').replace(/\\D/g, '');
      const contacts = storeCache.ContactCollection.getModelsArray() || [];
      const found = contacts.find((c) => {
        if (!c || c.isGroup) return false;
        const p =
          (c.phoneNumber && extractWidString(c.phoneNumber).split('@')[0].replace(/\\D/g, '')) ||
          (c.id && c.id.server === 'c.us' ? String(c.id.user || '') : '');
        if (targetPhone.length >= 8 && p && phonesEquivalent(p, targetPhone)) return true;
        if (targetName.length >= 2) {
          const cn = normalizeText(c.name || c.verifiedName || c.pushname || c.shortName || '');
          return cn && cn === targetName;
        }
        return false;
      });
      if (found) {
        const phone =
          (found.phoneNumber && extractWidString(found.phoneNumber).split('@')[0].replace(/\\D/g, '')) ||
          (found.id && found.id.server === 'c.us' ? String(found.id.user || '') : '');
        return {
          ok: true,
          chat: {
            jid: extractWidString(found.id),
            phone,
            name: String(found.name || found.verifiedName || found.pushname || '').trim(),
            avatarUrl:
              pickValidPicUrl(found.profilePicThumb) ||
              (storeCache.ProfilePicThumbCollection &&
              typeof storeCache.ProfilePicThumbCollection.get === 'function'
                ? pickValidPicUrl(storeCache.ProfilePicThumbCollection.get(found.id))
                : ''),
            isGroup: false,
            unreadCount: 0,
          },
        };
      }
    }

    return { ok: false, error: 'Contato não encontrado no Store.' };
  }

  async function handleGetAvatars(payload) {
    if (isMicActiveInPage()) {
      return { ok: true, avatars: {}, skipped: 'mic-active' };
    }
    ensureStoreHydrated();
    const items = Array.isArray(payload && payload.items) ? payload.items.slice(0, 8) : [];
    const avatars = {};
    if (items.length === 0) return { ok: true, avatars };

    // Single lightweight pass over chat names (avoids O(items * allChats) LidPnCache main-thread stalls!)
    const models = getAllChatModels();
    const byName = new Map();
    const recentIndividual = [];
    for (let i = 0; i < models.length; i++) {
      const c = models[i];
      if (!c || isGroupChatModel(c)) continue;
      const cn = normalizeText(extractNameFromChat(c));
      if (cn && !byName.has(cn)) byName.set(cn, c);
      recentIndividual.push(c);
    }
    recentIndividual.sort((a, b) => Number(b.t || 0) - Number(a.t || 0));
    const topRecent = recentIndividual.slice(0, 200);

    const findFastChat = (item) => {
      if (item.jid && storeCache.ChatCollection && typeof storeCache.ChatCollection.get === 'function') {
        const direct = storeCache.ChatCollection.get(item.jid);
        if (direct) return direct;
      }
      const normName = normalizeText(item.name || '');
      if (normName && byName.has(normName)) return byName.get(normName);
      const targetPhone = String(item.phone || '').replace(/\\D/g, '');
      if (targetPhone.length >= 8) {
        for (let i = 0; i < topRecent.length; i++) {
          const p = extractRealPhoneFromChat(topRecent[i]);
          if (p && phonesEquivalent(p, targetPhone)) return topRecent[i];
        }
      }
      return null;
    };

    const tasks = items.map(async (item) => {
      if (!item || !item.key || isMicActiveInPage()) return;
      const chat = findFastChat(item);
      let avatarUrl = chat ? extractAvatarUrlFromChat(chat) : '';
      let phone = chat ? extractRealPhoneFromChat(chat) : '';
      let wid = chat && (chat.id || (chat.contact && chat.contact.id));

      if (!wid && !chat) {
        const cleanDigits = String(item.phone || '').replace(/\\D/g, '');
        if (cleanDigits.length >= 10 && storeCache.WidFactory) {
          const waDigits =
            cleanDigits.length === 10 || cleanDigits.length === 11
              ? '55' + cleanDigits
              : cleanDigits;
          try {
            wid =
              typeof storeCache.WidFactory.createWid === 'function'
                ? storeCache.WidFactory.createWid(waDigits + '@c.us')
                : null;
          } catch {
            wid = null;
          }
        }
      }

      if (
        !avatarUrl &&
        !isMicActiveInPage() &&
        wid &&
        storeCache.ProfilePicThumbCollection &&
        typeof storeCache.ProfilePicThumbCollection.find === 'function'
      ) {
        try {
          const foundThumb = await Promise.race([
            storeCache.ProfilePicThumbCollection.find(wid),
            new Promise((r) => setTimeout(() => r(null), 1500)),
          ]);
          avatarUrl = pickValidPicUrl(foundThumb);
        } catch {
          // Contact may hide profile picture via privacy settings
        }
      }

      if (avatarUrl || phone) {
        avatars[item.key] = {
          avatarUrl: avatarUrl || '',
          phone: phone || '',
          jid: wid ? extractWidString(wid) : '',
        };
      }
    });

    await Promise.all(tasks);
    return { ok: true, avatars };
  }

  function formatMsgPreviewText(msg) {
    if (!msg) return '';
    const t = String(msg.type || '').toLowerCase();
    const caption = typeof msg.caption === 'string' ? msg.caption.trim() : '';
    if (t === 'image') return caption ? '📷 ' + caption.slice(0, 75) : '📷 Foto';
    if (t === 'video') return caption ? '🎥 ' + caption.slice(0, 75) : '🎥 Vídeo';
    if (t === 'document') {
      const fn = String(msg.filename || caption || 'Documento').trim();
      return '📄 ' + fn.slice(0, 75);
    }
    if (t === 'ptt' || t === 'audio') return '🎤 Áudio';
    if (t === 'sticker') return '🏷️ Figurinha';
    if (t === 'location') return '📍 Localização';
    if (t === 'vcard' || t === 'multi_vcard') return '👤 Contato';
    const body = typeof msg.body === 'string' ? msg.body.trim() : '';
    if (body && body.length < 300 && !/^[A-Za-z0-9+/=]{120,}$/.test(body)) {
      return body.replace(/\\s+/g, ' ').slice(0, 90);
    }
    return caption ? caption.slice(0, 90) : '';
  }

  function extractLastMsgSummaryFromChat(chat) {
    let lastMsg = null;
    try {
      if (chat && chat.msgs) {
        const arr =
          typeof chat.msgs.getModelsArray === 'function'
            ? chat.msgs.getModelsArray()
            : Array.isArray(chat.msgs._models)
              ? chat.msgs._models
              : [];
        for (let i = arr.length - 1; i >= 0; i--) {
          const m = arr[i];
          if (!m) continue;
          const mt = String(m.type || '').toLowerCase();
          if (mt === 'gp2' || mt === 'notification_template' || mt === 'e2e_notification' || mt === 'protocol' || mt === 'ciphertext') {
            continue;
          }
          lastMsg = m;
          break;
        }
      }
    } catch {
      lastMsg = null;
    }

    const lastReceivedFromMe = Boolean(
      (lastMsg && (lastMsg.id && lastMsg.id.fromMe !== undefined ? lastMsg.id.fromMe : lastMsg.fromMe)) ||
      (!lastMsg && chat && chat.lastReceivedKey && chat.lastReceivedKey.fromMe)
    );
    const tsSec = Number((lastMsg && lastMsg.t) || (chat && chat.t) || 0);
    const preview = formatMsgPreviewText(lastMsg);
    return {
      lastMsgTimeSec: tsSec,
      lastMsgFromMe: lastReceivedFromMe,
      lastMsgPreview: preview,
    };
  }

  function handleGetChatFeed(payload) {
    ensureStoreHydrated();
    const limit = Math.min(250, Math.max(20, Number((payload && payload.limit) || 120)));
    const models = getAllChatModels();
    const active = getActiveChatModel();
    const activeJid = active ? extractWidString(active.id) : '';

    // Pre-filter and pre-sort using ONLY cheap chat.t / unreadCount BEFORE touching LidPnCache/ProfilePic/msgs!
    // Makes large WhatsApp Business accounts (2000+ chats) 30x-50x faster with zero audio stutter.
    const candidates = [];
    for (let i = 0; i < models.length; i++) {
      const chat = models[i];
      if (!chat || isGroupChatModel(chat)) continue;
      const idObj = chat.id;
      const server = idObj && idObj.server ? String(idObj.server) : '';
      if (server === 'broadcast' || server === 'newsletter') continue;
      const t = Number(chat.t || 0);
      const unreadCount = Math.max(0, Number(chat.unreadCount || 0));
      candidates.push({ chat, t, unreadCount });
    }

    candidates.sort((a, b) => {
      if (b.t !== a.t) return b.t - a.t;
      return b.unreadCount - a.unreadCount;
    });

    // Keep top limit recent chats PLUS any older unread individual chats
    const selected = [];
    const seenChats = new Set();
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (selected.length < limit || c.unreadCount > 0) {
        if (!seenChats.has(c.chat)) {
          seenChats.add(c.chat);
          selected.push(c);
        }
      }
      if (selected.length >= limit + 40) break;
    }

    const items = [];
    for (let i = 0; i < selected.length; i++) {
      const chat = selected[i].chat;
      const jid = extractWidString(chat.id);
      if (!jid || jid === 'status@broadcast') continue;
      const name = extractNameFromChat(chat);
      const phone = extractRealPhoneFromChat(chat);
      if (!name && !phone) continue;
      const msgInfo = extractLastMsgSummaryFromChat(chat);
      const unreadCount = selected[i].unreadCount;
      items.push({
        jid,
        name: name || phone,
        phone,
        avatarUrl: extractAvatarUrlFromChat(chat),
        unreadCount,
        lastMsgTimeSec: msgInfo.lastMsgTimeSec || selected[i].t,
        lastMsgFromMe: msgInfo.lastMsgFromMe,
        lastMsgPreview: msgInfo.lastMsgPreview,
        isActive: Boolean(activeJid && jid === activeJid),
        archived: Boolean(chat.archive),
      });
    }

    items.sort((a, b) => (b.lastMsgTimeSec || 0) - (a.lastMsgTimeSec || 0));
    return {
      ok: true,
      loader: storeCache.loader,
      totalChats: candidates.length,
      chats: items.slice(0, limit),
    };
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      try {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Falha ao ler Blob.'));
        reader.readAsDataURL(blob);
      } catch (err) {
        reject(err);
      }
    });
  }

  // Bounded LRU Blob URL manager with automatic URL.revokeObjectURL (eliminates RAM leak)
  const MAX_BRIDGE_BLOB_URLS = 60;
  const cachedBridgeBlobUrls = new Map();

  function revokeAllBridgeBlobUrls() {
    let count = 0;
    for (const url of cachedBridgeBlobUrls.values()) {
      try {
        URL.revokeObjectURL(url);
        count++;
      } catch {
        // ignore revoke error
      }
    }
    cachedBridgeBlobUrls.clear();
    return count;
  }

  function getOrCreateCachedBlobUrl(blob) {
    if (!(blob instanceof Blob)) return '';
    if (cachedBridgeBlobUrls.has(blob)) {
      const existing = cachedBridgeBlobUrls.get(blob);
      cachedBridgeBlobUrls.delete(blob);
      cachedBridgeBlobUrls.set(blob, existing);
      return existing;
    }
    try {
      while (cachedBridgeBlobUrls.size >= MAX_BRIDGE_BLOB_URLS) {
        const oldestKey = cachedBridgeBlobUrls.keys().next().value;
        const oldestUrl = cachedBridgeBlobUrls.get(oldestKey);
        cachedBridgeBlobUrls.delete(oldestKey);
        try {
          URL.revokeObjectURL(oldestUrl);
        } catch {
          // ignore
        }
      }
      const u = URL.createObjectURL(blob);
      cachedBridgeBlobUrls.set(blob, u);
      return u;
    } catch {
      return '';
    }
  }

  function extractHdUrlFromMediaBlobSync(mediaBlob) {
    if (!mediaBlob) return '';
    try {
      if (mediaBlob instanceof Blob) {
        return mediaBlob.size > 2048 ? getOrCreateCachedBlobUrl(mediaBlob) : '';
      }
      if (typeof mediaBlob.url === 'function') {
        const u = mediaBlob.url();
        if (u && u.startsWith('blob:')) return u;
      }
      if (typeof mediaBlob._url === 'string' && mediaBlob._url.startsWith('blob:')) {
        return mediaBlob._url;
      }
      if (mediaBlob._blob instanceof Blob && mediaBlob._blob.size > 2048) {
        return getOrCreateCachedBlobUrl(mediaBlob._blob);
      }
      if (typeof mediaBlob.forceToBlob === 'function') {
        const b = mediaBlob.forceToBlob();
        if (b instanceof Blob && b.size > 2048) {
          return getOrCreateCachedBlobUrl(b);
        }
      }
    } catch {
      // ignore sync blob inspection errors
    }
    return '';
  }

  function extractBestMediaPreviewFromMsg(msg) {
    try {
      const type = String((msg && msg.type) || '').toLowerCase();
      const md = msg && msg.mediaData;

      // 1. For images: ALWAYS check already-decrypted full-res mediaBlob FIRST (razor-sharp HD!)
      if (type === 'image') {
        const blobCandidates = [
          md && md.mediaBlob,
          msg && msg.mediaObject && msg.mediaObject.contentInfo && msg.mediaObject.contentInfo.mediaBlob,
          msg && msg.mediaObject && msg.mediaObject.mediaBlob,
        ];
        for (let i = 0; i < blobCandidates.length; i++) {
          const hdUrl = extractHdUrlFromMediaBlobSync(blobCandidates[i]);
          if (hdUrl) return { url: hdUrl, isHd: true };
        }
      }

      // 2. Fallback to preview thumbnail (marked isHd: false for images so modal upgrades it to HD)
      if (md && md.preview) {
        if (typeof md.preview.url === 'function') {
          const u = md.preview.url();
          if (u && (u.startsWith('blob:') || u.startsWith('data:image/'))) {
            return { url: u, isHd: type === 'video' };
          }
        }
        if (typeof md.preview.getBase64 === 'function') {
          const b64 = md.preview.getBase64();
          if (b64) {
            return {
              url: b64.startsWith('data:') ? b64 : 'data:image/jpeg;base64,' + b64,
              isHd: false,
            };
          }
        }
        if (typeof md.preview._url === 'string' && md.preview._url) {
          return { url: md.preview._url, isHd: type === 'video' };
        }
      }
      if (typeof msg.body === 'string' && msg.body.length > 40) {
        if (msg.body.startsWith('data:image/')) return { url: msg.body, isHd: false };
        if (/^[A-Za-z0-9+/=\\r\\n]+$/.test(msg.body.slice(0, 120))) {
          return {
            url: 'data:image/jpeg;base64,' + msg.body.replace(/\\s+/g, ''),
            isHd: false,
          };
        }
      }
    } catch {
      // ignore preview read error
    }
    return { url: '', isHd: false };
  }

  function getActiveChatMsgsArray(chat) {
    if (!chat || !chat.msgs) return [];
    if (typeof chat.msgs.getModelsArray === 'function') {
      return chat.msgs.getModelsArray() || [];
    }
    if (Array.isArray(chat.msgs._models)) {
      return chat.msgs._models;
    }
    return [];
  }

  async function handleGetChatMedia(payload) {
    ensureStoreHydrated();
    const chat = getActiveChatModel();
    if (!chat) {
      return { ok: false, error: 'Nenhuma conversa ativa no Store.' };
    }

    const shouldLoadEarlier = Boolean(payload && payload.loadEarlier);
    const passes = Math.min(6, Math.max(1, Number((payload && payload.passes) || 2)));
    let loadedEarlierCount = 0;

    if (shouldLoadEarlier) {
      for (let p = 0; p < passes; p++) {
        const beforeCount = getActiveChatMsgsArray(chat).length;
        try {
          if (typeof chat.loadEarlierMsgs === 'function') {
            await Promise.race([
              chat.loadEarlierMsgs(),
              new Promise((r) => setTimeout(r, 2800)),
            ]);
          } else if (
            storeCache.LoadEarlierMsgs &&
            typeof storeCache.LoadEarlierMsgs.loadEarlierMsgs === 'function'
          ) {
            await Promise.race([
              storeCache.LoadEarlierMsgs.loadEarlierMsgs(chat),
              new Promise((r) => setTimeout(r, 2800)),
            ]);
          } else {
            break;
          }
        } catch {
          break;
        }
        const afterCount = getActiveChatMsgsArray(chat).length;
        if (afterCount <= beforeCount) break;
        loadedEarlierCount += afterCount - beforeCount;
      }
    }

    const msgs = getActiveChatMsgsArray(chat);
    const items = [];
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (!m) continue;
      const type = String(m.type || '').toLowerCase();
      // Only include photos, videos, and documents/PDFs (audios intentionally excluded)
      if (type !== 'image' && type !== 'video' && type !== 'document') continue;

      const msgId = extractWidString(m.id);
      if (!msgId) continue;
      const isFromMe = Boolean(m.id && m.id.fromMe !== undefined ? m.id.fromMe : m.fromMe);
      const mimetype = String(m.mimetype || (type === 'image' ? 'image/jpeg' : type === 'video' ? 'video/mp4' : 'application/octet-stream'));
      const filename = String(m.filename || '').trim();
      const caption = typeof m.caption === 'string' ? m.caption.trim().slice(0, 120) : '';
      const previewInfo = type === 'document' ? { url: '', isHd: false } : extractBestMediaPreviewFromMsg(m);

      items.push({
        msgId,
        type,
        mimetype,
        filename,
        caption,
        timestampSec: Number(m.t || 0),
        isFromMe,
        size: Number(m.size || 0),
        thumbnailDataUrl: previewInfo.url,
        isPreviewHd: Boolean(previewInfo.isHd),
        hasDirectPath: Boolean(m.directPath || m.deprecatedMms3Url || (m.mediaData && m.mediaData.mediaBlob)),
      });
    }

    const hasMoreEarlier = Boolean(
      !(chat.msgs && chat.msgs.msgLoadState && chat.msgs.msgLoadState.noEarlierMsgs)
    );

    return {
      ok: true,
      totalMsgs: msgs.length,
      loadedEarlierCount,
      hasMoreEarlier,
      items,
    };
  }

  async function extractBlobFromOpaqueOrMediaBlob(mediaBlob) {
    if (!mediaBlob) return null;
    if (mediaBlob instanceof Blob) return mediaBlob;
    if (typeof mediaBlob.forceToBlob === 'function') {
      try {
        const b = mediaBlob.forceToBlob();
        if (b instanceof Blob) return b;
      } catch {
        // try next
      }
    }
    if (mediaBlob._blob instanceof Blob) return mediaBlob._blob;
    if (typeof mediaBlob.url === 'function') {
      const u = mediaBlob.url();
      if (u && u.startsWith('blob:')) {
        const resp = await fetch(u);
        return await resp.blob();
      }
    }
    if (typeof mediaBlob._url === 'string' && mediaBlob._url.startsWith('blob:')) {
      const resp = await fetch(mediaBlob._url);
      return await resp.blob();
    }
    return null;
  }

  async function extractAnyDecryptedBlobFromMsg(msg) {
    const candidates = [
      msg && msg.mediaData && msg.mediaData.mediaBlob,
      msg && msg.mediaObject && msg.mediaObject.contentInfo && msg.mediaObject.contentInfo.mediaBlob,
      msg && msg.mediaObject && msg.mediaObject.mediaBlob,
    ];
    for (let i = 0; i < candidates.length; i++) {
      const b = await extractBlobFromOpaqueOrMediaBlob(candidates[i]);
      if (b && b.size > 0) return b;
    }
    return null;
  }

  async function buildBridgeMediaPayload(blob, mimetype, filename, forceDataUrl) {
    const finalMime = blob.type || mimetype;
    const blobUrl = getOrCreateCachedBlobUrl(blob);
    let dataUrl = '';
    if (forceDataUrl || !blobUrl || blob.size <= 350000) {
      try {
        dataUrl = await blobToDataUrl(blob);
      } catch {
        dataUrl = '';
      }
    }
    return {
      ok: true,
      blobUrl,
      dataUrl,
      mimetype: finalMime,
      filename,
      size: blob.size,
      isFullRes: true,
    };
  }

  async function handleDownloadMediaMsg(payload) {
    ensureStoreHydrated();
    const targetId = String((payload && payload.msgId) || '').trim();
    const forceDataUrl = Boolean(payload && payload.forceDataUrl);
    if (!targetId) return { ok: false, error: 'msgId ausente.' };

    const chat = getActiveChatModel();
    let msg = null;
    if (chat) {
      const arr = getActiveChatMsgsArray(chat);
      msg = arr.find((m) => m && extractWidString(m.id) === targetId) || null;
    }
    if (!msg && storeCache.MsgCollection && typeof storeCache.MsgCollection.get === 'function') {
      msg = storeCache.MsgCollection.get(targetId) || null;
    }
    if (!msg) {
      return { ok: false, error: 'Mensagem de mídia não encontrada no Store.' };
    }

    const mimetype = String(
      msg.mimetype ||
        (msg.type === 'image' ? 'image/jpeg' : msg.type === 'video' ? 'video/mp4' : 'application/octet-stream')
    );
    const filename = String(msg.filename || '').trim();
    const expectedSize = Number(msg.size || 0);
    const isLikelyMicroThumb = (blob) =>
      msg.type === 'image' && expectedSize > 8000 && blob.size < Math.min(3500, expectedSize * 0.2);

    // 1. Already decrypted in mediaData.mediaBlob or mediaObject
    try {
      const existingBlob = await extractAnyDecryptedBlobFromMsg(msg);
      if (existingBlob && existingBlob.size > 0 && !isLikelyMicroThumb(existingBlob)) {
        return await buildBridgeMediaPayload(existingBlob, mimetype, filename, forceDataUrl);
      }
    } catch {
      // continue to download
    }

    // 2. Ask msg.downloadMedia() to fetch & decrypt full resolution, waiting briefly for mediaBlob to settle
    if (typeof msg.downloadMedia === 'function') {
      try {
        await Promise.race([
          msg.downloadMedia({
            downloadEvenIfExpensive: true,
            rmrReason: 1,
            isUserInitiated: true,
          }),
          new Promise((r) => setTimeout(r, 12000)),
        ]);
        for (let waitPass = 0; waitPass < 8; waitPass++) {
          const downloadedBlob = await extractAnyDecryptedBlobFromMsg(msg);
          if (downloadedBlob && downloadedBlob.size > 0 && !isLikelyMicroThumb(downloadedBlob)) {
            return await buildBridgeMediaPayload(downloadedBlob, mimetype, filename, forceDataUrl);
          }
          if (msg.mediaData && msg.mediaData.mediaStage === 'RESOLVED') break;
          await new Promise((r) => setTimeout(r, 160));
        }
      } catch {
        // try DownloadManager next
      }
    }

    // 3. Fallback: WAWebDownloadMedia action module if present
    if (typeof storeCache.DownloadMediaAction === 'function') {
      try {
        await Promise.race([
          storeCache.DownloadMediaAction({
            msg,
            downloadEvenIfExpensive: true,
            rmrReason: 1,
            isUserInitiated: true,
          }),
          new Promise((r) => setTimeout(r, 10000)),
        ]);
        const actionBlob = await extractAnyDecryptedBlobFromMsg(msg);
        if (actionBlob && actionBlob.size > 0 && !isLikelyMicroThumb(actionBlob)) {
          return await buildBridgeMediaPayload(actionBlob, mimetype, filename, forceDataUrl);
        }
      } catch {
        // try DownloadManager next
      }
    }

    // 4. Fallback: DownloadManager.downloadAndMaybeDecrypt directly from WhatsApp CDN
    if (
      storeCache.DownloadManager &&
      typeof storeCache.DownloadManager.downloadAndMaybeDecrypt === 'function' &&
      msg.directPath &&
      msg.mediaKey
    ) {
      try {
        const decrypted = await Promise.race([
          storeCache.DownloadManager.downloadAndMaybeDecrypt({
            directPath: msg.directPath,
            encFilehash: msg.encFilehash,
            filehash: msg.filehash,
            mediaKey: msg.mediaKey,
            mediaKeyTimestamp: msg.mediaKeyTimestamp,
            type: msg.type,
            signal: typeof AbortController !== 'undefined' ? new AbortController().signal : undefined,
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 14000)),
        ]);
        if (decrypted) {
          const blob =
            decrypted instanceof Blob
              ? decrypted
              : new Blob([decrypted], { type: mimetype });
          if (blob.size > 0 && !isLikelyMicroThumb(blob)) {
            return await buildBridgeMediaPayload(blob, mimetype, filename, forceDataUrl);
          }
        }
      } catch {
        // do not silently downgrade to 32x32 blurry micro-thumbnail
      }
    }

    return {
      ok: false,
      isFullRes: false,
      error: 'Não foi possível baixar o arquivo original em HD (pode ter expirado no servidor do WhatsApp).',
    };
  }

  function postToContent(payload) {
    window.postMessage(
      Object.assign({ channel: CHANNEL, direction: 'to-content' }, payload),
      window.location.origin
    );
  }

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    if (event.origin && event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || msg.channel !== CHANNEL || msg.direction !== 'to-page' || !msg.requestId) return;

    // Zero main-thread Store work during active microphone recording
    if (
      isMicActiveInPage() &&
      (msg.action === 'GET_CHAT_FEED' || msg.action === 'GET_ACTIVE_CHAT' || msg.action === 'GET_AVATARS')
    ) {
      postToContent({ requestId: msg.requestId, response: { ok: false, skipped: 'mic-active' } });
      return;
    }

    let response;
    try {
      switch (msg.action) {
        case 'PING': {
          const ready = ensureStoreHydrated();
          response = {
            ok: true,
            ready,
            loader: storeCache.loader,
            capabilities: {
              openChat: Boolean(storeCache.Cmd),
              chatList: Boolean(storeCache.ChatCollection),
              contacts: Boolean(storeCache.ContactCollection),
              profilePics: Boolean(storeCache.ProfilePicThumbCollection),
              widFactory: Boolean(storeCache.WidFactory),
              chatMedia: Boolean(storeCache.ChatCollection),
              downloadMedia: Boolean(storeCache.DownloadManager || storeCache.MsgCollection),
            },
          };
          break;
        }
        case 'GET_ACTIVE_CHAT': {
          ensureStoreHydrated();
          const active = getActiveChatModel();
          response = active
            ? { ok: true, chat: serializeChatModel(active) }
            : { ok: false, error: 'Nenhum chat ativo no Store.' };
          break;
        }
        case 'RESOLVE_CONTACT': {
          response = handleResolveContact(msg.payload);
          break;
        }
        case 'OPEN_CHAT': {
          response = await handleOpenChat(msg.payload);
          break;
        }
        case 'GET_AVATARS': {
          response = await handleGetAvatars(msg.payload);
          break;
        }
        case 'GET_CHAT_FEED': {
          response = handleGetChatFeed(msg.payload);
          break;
        }
        case 'GET_CHAT_MEDIA': {
          response = await handleGetChatMedia(msg.payload);
          break;
        }
        case 'DOWNLOAD_MEDIA_MSG': {
          response = await handleDownloadMediaMsg(msg.payload);
          break;
        }
        case 'SCAN_RECENT_MEDIA': {
          response = handleScanRecentMedia(msg.payload);
          break;
        }
        case 'PREPARE_ARCHIVER_MEDIA': {
          response = await handlePrepareArchiverMedia(msg.payload);
          break;
        }
        case 'READ_ARCHIVER_CHUNK': {
          response = await handleReadArchiverChunk(msg.payload);
          break;
        }
        case 'RELEASE_ARCHIVER_MEDIA': {
          response = handleReleaseArchiverMedia(msg.payload);
          break;
        }
        case 'REVOKE_MEDIA_BLOBS': {
          response = { ok: true, revoked: revokeAllBridgeBlobUrls() };
          break;
        }
        default:
          response = { ok: false, error: 'Ação desconhecida: ' + String(msg.action || '') };
      }
    } catch (err) {
      response = { ok: false, error: err && err.message ? err.message : String(err) };
    }

    postToContent({ requestId: msg.requestId, response });
  });

  // =========================================================================
  // ARQUIVADOR AUTOMÁTICO WHATSAPP (Store real-time + chunked 512 KB streaming)
  // =========================================================================
  const ARCHIVER_CHUNK_BYTES = 524288; // 512 KB raw (~683 KB base64, safe under 1 MB Native Messaging limit)
  const archiverBlobStore = new Map();
  let archiverMsgListenerInstalled = false;

  function mapMsgTypeToArchiverCategory(rawType) {
    const t = String(rawType || '').toLowerCase();
    if (t === 'document') return 'Documentos';
    if (t === 'image') return 'Imagens';
    if (t === 'video') return 'Vídeos';
    if (t === 'audio' || t === 'ptt') return 'Áudios';
    return '';
  }

  function extractArchiverMetaFromMsg(m, chatHint) {
    if (!m) return null;
    const category = mapMsgTypeToArchiverCategory(m.type);
    if (!category) return null;
    const isFromMe = Boolean(m.id && m.id.fromMe !== undefined ? m.id.fromMe : m.fromMe);
    if (isFromMe) return null;

    const msgId = extractWidString(m.id);
    if (!msgId) return null;

    let chat = chatHint || m.chat || null;
    const remoteWid = (m.id && m.id.remote) || m.from || (chat && chat.id);
    const remoteJid = extractWidString(remoteWid);
    if (remoteJid.includes('@g.us') || remoteJid.includes('@broadcast') || remoteJid.includes('status@')) {
      return null;
    }
    if (!chat && remoteWid && storeCache.ChatCollection && typeof storeCache.ChatCollection.get === 'function') {
      try {
        chat = storeCache.ChatCollection.get(remoteWid) || storeCache.ChatCollection.get(remoteJid) || null;
      } catch {
        chat = null;
      }
    }
    if (chat && isGroupChatModel(chat)) return null;

    let phone = chat ? extractRealPhoneFromChat(chat) : '';
    if (!phone && remoteWid) {
      const userPart = String(remoteJid.split('@')[0] || '').replace(/\\D/g, '');
      if (remoteJid.endsWith('@c.us') && userPart.length >= 8) {
        phone = userPart;
      } else if (remoteJid.endsWith('@lid') && storeCache.LidPnCache) {
        try {
          const fn =
            storeCache.LidPnCache.getPhoneNumber ||
            storeCache.LidPnCache.getPhoneNumberForLid;
          if (typeof fn === 'function') {
            const resolved = fn(remoteWid);
            const digits = extractWidString(resolved).split('@')[0].replace(/\\D/g, '');
            if (digits.length >= 8) phone = digits;
          }
        } catch {
          // ignore
        }
      }
    }

    const clientName =
      (chat && extractNameFromChat(chat)) ||
      String(m.notifyName || '').trim() ||
      phone ||
      'Contato';

    const defaultMime =
      category === 'Imagens'
        ? 'image/jpeg'
        : category === 'Vídeos'
          ? 'video/mp4'
          : category === 'Áudios'
            ? 'audio/ogg'
            : 'application/octet-stream';

    return {
      msgId,
      isFromMe: false,
      isGroup: false,
      jid: remoteJid,
      phone,
      clientName,
      category,
      type: String(m.type || '').toLowerCase(),
      mimeType: String(m.mimetype || defaultMime),
      filename: String(m.filename || '').trim(),
      size: Number(m.size || 0),
      timestampSec: Number(m.t || Math.floor(Date.now() / 1000)),
    };
  }

  function installArchiverMsgListener() {
    if (archiverMsgListenerInstalled) return;
    if (!storeCache.MsgCollection || typeof storeCache.MsgCollection.on !== 'function') return;
    try {
      storeCache.MsgCollection.on('add', (msgModel) => {
        if (!msgModel || isMicActiveInPage()) return;
        const meta = extractArchiverMetaFromMsg(msgModel, null);
        if (!meta) return;
        postToContent({
          type: 'ARCHIVER_INCOMING_MEDIA',
          item: meta,
        });
      });
      archiverMsgListenerInstalled = true;
    } catch {
      // Fallback: SCAN_RECENT_MEDIA periodic catch-up still works
    }
  }

  function handleScanRecentMedia(payload) {
    if (isMicActiveInPage()) {
      return { ok: true, items: [], skipped: 'mic-active' };
    }
    ensureStoreHydrated();
    const maxChats = Math.min(80, Math.max(5, Number((payload && payload.maxChats) || 35)));
    const maxMsgsPerChat = Math.min(50, Math.max(5, Number((payload && payload.maxMsgsPerChat) || 25)));
    const models = getAllChatModels();
    const individual = [];
    for (let i = 0; i < models.length; i++) {
      const c = models[i];
      if (!c || isGroupChatModel(c)) continue;
      individual.push(c);
    }
    individual.sort((a, b) => Number(b.t || 0) - Number(a.t || 0));
    const slice = individual.slice(0, maxChats);
    const active = getActiveChatModel();
    if (active && !isGroupChatModel(active) && !slice.includes(active)) {
      slice.unshift(active);
    }

    const items = [];
    const seen = new Set();
    for (let i = 0; i < slice.length; i++) {
      const chat = slice[i];
      const msgs = getActiveChatMsgsArray(chat);
      const startIdx = Math.max(0, msgs.length - maxMsgsPerChat);
      for (let j = msgs.length - 1; j >= startIdx; j--) {
        const meta = extractArchiverMetaFromMsg(msgs[j], chat);
        if (!meta || seen.has(meta.msgId)) continue;
        seen.add(meta.msgId);
        items.push(meta);
      }
    }
    return { ok: true, items };
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    const parts = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
    }
    return btoa(parts.join(''));
  }

  function findMsgModelAnywhere(msgId, jidHint) {
    if (storeCache.MsgCollection && typeof storeCache.MsgCollection.get === 'function') {
      const direct = storeCache.MsgCollection.get(msgId);
      if (direct) return direct;
    }
    if (jidHint && storeCache.ChatCollection && typeof storeCache.ChatCollection.get === 'function') {
      const ch = storeCache.ChatCollection.get(jidHint);
      if (ch) {
        const found = getActiveChatMsgsArray(ch).find((m) => m && extractWidString(m.id) === msgId);
        if (found) return found;
      }
    }
    const active = getActiveChatModel();
    if (active) {
      const found = getActiveChatMsgsArray(active).find((m) => m && extractWidString(m.id) === msgId);
      if (found) return found;
    }
    const models = getAllChatModels();
    for (let i = 0; i < models.length; i++) {
      const ch = models[i];
      if (!ch || isGroupChatModel(ch)) continue;
      const found = getActiveChatMsgsArray(ch).find((m) => m && extractWidString(m.id) === msgId);
      if (found) return found;
    }
    return null;
  }

  async function handlePrepareArchiverMedia(payload) {
    ensureStoreHydrated();
    const msgId = String((payload && payload.msgId) || '').trim();
    const jid = String((payload && payload.jid) || '').trim();
    if (!msgId) return { ok: false, error: 'msgId ausente.' };

    const msg = findMsgModelAnywhere(msgId, jid);
    if (!msg) {
      return { ok: false, error: 'Mensagem de mídia não localizada na memória do WhatsApp Web.' };
    }

    const category = mapMsgTypeToArchiverCategory(msg.type);
    const defaultMime =
      category === 'Imagens'
        ? 'image/jpeg'
        : category === 'Vídeos'
          ? 'video/mp4'
          : category === 'Áudios'
            ? 'audio/ogg'
            : 'application/octet-stream';
    const mimetype = String(msg.mimetype || defaultMime);
    const filename = String(msg.filename || '').trim();
    const expectedSize = Number(msg.size || 0);
    const isLikelyMicroThumb = (blob) =>
      msg.type === 'image' && expectedSize > 8000 && blob.size < Math.min(3500, expectedSize * 0.2);

    let blob = null;
    try {
      const existing = await extractAnyDecryptedBlobFromMsg(msg);
      if (existing && existing.size > 0 && !isLikelyMicroThumb(existing)) {
        blob = existing;
      }
    } catch {
      blob = null;
    }

    if (!blob && typeof msg.downloadMedia === 'function') {
      try {
        await Promise.race([
          msg.downloadMedia({
            downloadEvenIfExpensive: true,
            rmrReason: 1,
            isUserInitiated: true,
          }),
          new Promise((r) => setTimeout(r, 25000)),
        ]);
        for (let pass = 0; pass < 10; pass++) {
          const b = await extractAnyDecryptedBlobFromMsg(msg);
          if (b && b.size > 0 && !isLikelyMicroThumb(b)) {
            blob = b;
            break;
          }
          if (msg.mediaData && msg.mediaData.mediaStage === 'RESOLVED') break;
          await new Promise((r) => setTimeout(r, 180));
        }
      } catch {
        // try next fallback
      }
    }

    if (!blob && typeof storeCache.DownloadMediaAction === 'function') {
      try {
        await Promise.race([
          storeCache.DownloadMediaAction({
            msg,
            downloadEvenIfExpensive: true,
            rmrReason: 1,
            isUserInitiated: true,
          }),
          new Promise((r) => setTimeout(r, 25000)),
        ]);
        const b = await extractAnyDecryptedBlobFromMsg(msg);
        if (b && b.size > 0 && !isLikelyMicroThumb(b)) {
          blob = b;
        }
      } catch {
        // try DownloadManager
      }
    }

    if (
      !blob &&
      storeCache.DownloadManager &&
      typeof storeCache.DownloadManager.downloadAndMaybeDecrypt === 'function' &&
      msg.directPath &&
      msg.mediaKey
    ) {
      try {
        const decrypted = await Promise.race([
          storeCache.DownloadManager.downloadAndMaybeDecrypt({
            directPath: msg.directPath,
            encFilehash: msg.encFilehash,
            filehash: msg.filehash,
            mediaKey: msg.mediaKey,
            mediaKeyTimestamp: msg.mediaKeyTimestamp,
            type: msg.type,
            signal: typeof AbortController !== 'undefined' ? new AbortController().signal : undefined,
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 35000)),
        ]);
        if (decrypted) {
          const b = decrypted instanceof Blob ? decrypted : new Blob([decrypted], { type: mimetype });
          if (b.size > 0 && !isLikelyMicroThumb(b)) {
            blob = b;
          }
        }
      } catch {
        blob = null;
      }
    }

    if (!blob || blob.size === 0) {
      return {
        ok: false,
        error: 'Não foi possível descriptografar o arquivo original (mídia pode ter expirado no WhatsApp).',
      };
    }

    const transferKey = 'arc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
    const totalChunks = Math.max(1, Math.ceil(blob.size / ARCHIVER_CHUNK_BYTES));
    const cleanupTimer = setTimeout(() => {
      archiverBlobStore.delete(transferKey);
    }, 10 * 60 * 1000);
    archiverBlobStore.set(transferKey, { blob, cleanupTimer });

    return {
      ok: true,
      transferKey,
      totalSize: blob.size,
      totalChunks,
      mimetype: blob.type || mimetype,
      filename,
    };
  }

  async function handleReadArchiverChunk(payload) {
    const transferKey = String((payload && payload.transferKey) || '');
    const chunkIndex = Number((payload && payload.chunkIndex) || 0);
    const entry = archiverBlobStore.get(transferKey);
    if (!entry || !entry.blob) {
      return { ok: false, error: 'Buffer de mídia expirado ou não encontrado.' };
    }
    const start = chunkIndex * ARCHIVER_CHUNK_BYTES;
    const end = Math.min(entry.blob.size, start + ARCHIVER_CHUNK_BYTES);
    const sliceBlob = entry.blob.slice(start, end);
    const buf = await sliceBlob.arrayBuffer();
    return {
      ok: true,
      chunkIndex,
      byteLength: buf.byteLength,
      dataBase64: arrayBufferToBase64(buf),
    };
  }

  function handleReleaseArchiverMedia(payload) {
    const transferKey = String((payload && payload.transferKey) || '');
    const entry = archiverBlobStore.get(transferKey);
    if (entry) {
      clearTimeout(entry.cleanupTimer);
      archiverBlobStore.delete(transferKey);
    }
    return { ok: true };
  }

  // Poll briefly until WhatsApp Web finishes booting its internal modules, then announce ready
  let bootChecks = 0;
  const announceIfReady = () => {
    bootChecks++;
    if (ensureStoreHydrated()) {
      installArchiverMsgListener();
      postToContent({
        type: 'BRIDGE_READY',
        ready: true,
        loader: storeCache.loader,
      });
      return;
    }
    if (bootChecks < 25) {
      setTimeout(announceIfReady, 1000);
    }
  };
  announceIfReady();
})();`;

  return {
    ...getManifestAndPopupExtensionFiles(normalizedOrigin),
    ...getSharedExtensionFiles(normalizedOrigin),
    ...getBackgroundExtensionFiles(),
    ...getContentModuleExtensionFiles(),
    'content/main.js': contentMainJs,
    'wa-page-bridge.js': waPageBridgeJs,
    'styles.css': stylesCss,
  };
}

export const MODULE_4_BACKEND_SNIPPET = `// Módulo 4: Integração Google Drive + Gmail API (Express + googleapis)
// Variáveis de ambiente necessárias:
// CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN, ROOT_FOLDER_ID

import express from 'express';
import { google } from 'googleapis';

const router = express.Router();

function getOAuthClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.CLIENT_ID,
    process.env.CLIENT_SECRET
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.REFRESH_TOKEN,
  });
  return oauth2Client;
}

async function findOrCreateFolder(drive: any, name: string, parentId: string) {
  const safeName = name.replace(/'/g, "\\'");
  const list = await drive.files.list({
    q: \`name = '\${safeName}' and '\${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false\`,
    fields: 'files(id, name)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  if (list.data.files?.length) return list.data.files[0].id;

  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    },
    fields: 'id',
    supportsAllDrives: true,
  });
  return created.data.id;
}

router.post('/api/integrations/dispatch-claim', async (req, res) => {
  const {
    clientName,
    occurrenceDate,
    policyType,
    coverage,
    insurerEmail,
    subject,
    htmlBody,
    checklist,
    templateFormFileId,
  } = req.body;

  const auth = getOAuthClient();
  const drive = google.drive({ version: 'v3', auth });
  const gmail = google.gmail({ version: 'v1', auth });

  // 1. Hierarquia Google Drive: Sinistros / [Ano] / [Cliente] / [Data - Tipo - Cobertura]
  const year = occurrenceDate.slice(0, 4);
  const yearFolderId = await findOrCreateFolder(drive, year, process.env.ROOT_FOLDER_ID!);
  const clientFolderId = await findOrCreateFolder(drive, clientName, yearFolderId);
  const claimFolderName = \`\${occurrenceDate} - \${policyType} - \${coverage}\`;
  const claimFolderId = await findOrCreateFolder(drive, claimFolderName, clientFolderId);

  // 2. Copia formulário modelo da seguradora se configurado
  if (templateFormFileId) {
    await drive.files.copy({
      fileId: templateFormFileId,
      requestBody: { parents: [claimFolderId] },
      supportsAllDrives: true,
    });
  }

  // 3. Salva checklist.txt dentro da pasta do sinistro
  const checklistContent = checklist.map((item: string, i: number) => \`[ ] \${i + 1}. \${item}\`).join('\\n');
  await drive.files.create({
    requestBody: { name: 'checklist.txt', parents: [claimFolderId] },
    media: { mimeType: 'text/plain', body: checklistContent },
    supportsAllDrives: true,
  });

  // 4. Disparo autenticado via Gmail API
  const rawMessage = [
    \`To: \${insurerEmail}\`,
    'Content-Type: text/html; charset=utf-8',
    'MIME-Version: 1.0',
    \`Subject: =?utf-8?B?\${Buffer.from(subject).toString('base64')}?=\`,
    '',
    htmlBody,
  ].join('\\r\\n');

  const encodedMessage = Buffer.from(rawMessage)
    .toString('base64')
    .replace(/\\+/g, '-')
    .replace(/\\//g, '_')
    .replace(/=+$/, '');

  await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw: encodedMessage },
  });

  res.json({ ok: true, claimFolderId });
});

export default router;`;
