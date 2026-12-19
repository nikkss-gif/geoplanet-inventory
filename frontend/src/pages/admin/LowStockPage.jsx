import React from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { LowStockSettingsPanel } from '@/components/shared/LowStockSettingsPanel';

export function LowStockPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stock Alerts"
        title="Low Stock Alerts"
        description="Configure category-wise and item-wise minimum stock thresholds, monitor low or out-of-stock items, and sync admin notifications."
      />
      <LowStockSettingsPanel />
    </div>
  );
}
