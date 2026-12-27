import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WorkbenchProvider } from '../src/store/WorkbenchContext';
import { App } from '../src/App';
import { ReconstructabilityMatrix } from '../src/components/FingerprintMatrix/ReconstructabilityMatrix';
import { ProvenanceSchemaLab } from '../src/components/FingerprintMatrix/ProvenanceSchemaLab';
import { OpenApiMockTab } from '../src/components/ContractStudio/OpenApiMockTab';
import { AiLoopBoardTab } from '../src/components/ContractStudio/AiLoopBoardTab';
import { SeedDataPipelineTab } from '../src/components/ContractStudio/SeedDataPipelineTab';
import { DrDrillSimulator } from '../src/components/VerifyHarden/DrDrillSimulator';
import { EmpiricalStatsLab } from '../src/components/VerifyHarden/EmpiricalStatsLab';

describe('Upgraded RCV Platform UI Integration', () => {
  it('opens PlatformExportModal from header and renders all 9 stage engineering artifacts', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('导出工程包'));
    expect(screen.getByText('RCV 全阶段工程资产导出中心')).toBeInTheDocument();
    expect(screen.getByText('openapi-3.0.3.yaml')).toBeInTheDocument();
    expect(screen.getByText('rcv-prov-o.jsonld')).toBeInTheDocument();
    expect(screen.getByText('automator-compat-launcher.mjs')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('关闭导出弹窗'));
    expect(screen.queryByText('RCV 全阶段工程资产导出中心')).not.toBeInTheDocument();
  });

  it('toggles Hard Safety Gate What-If simulator inside ReconstructabilityMatrix', () => {
    render(
      <WorkbenchProvider>
        <ReconstructabilityMatrix />
      </WorkbenchProvider>
    );
    fireEvent.click(screen.getByText(/硬门控试算器/));
    expect(screen.getByText(/125 离散态分布/)).toBeInTheDocument();
    expect(screen.getByText(/证据安全硬门控触发/)).toBeInTheDocument();
  });

  it('renders ProvenanceSchemaLab with GenSON field inference and PROV-O entities', () => {
    render(
      <WorkbenchProvider>
        <ProvenanceSchemaLab />
      </WorkbenchProvider>
    );
    expect(screen.getByText(/多样本 JSON Schema 增量合并器/)).toBeInTheDocument();
    expect(screen.getByText(/W3C PROV-O 血缘溯源图谱/)).toBeInTheDocument();
    expect(screen.getByText('ticketPrice')).toBeInTheDocument();
  });

  it('toggles Contract Governance & Breaking-Diff simulation inside OpenApiMockTab', () => {
    render(
      <WorkbenchProvider>
        <OpenApiMockTab />
      </WorkbenchProvider>
    );
    fireEvent.click(screen.getByText('契约治理'));
    expect(screen.getByText(/OpenAPI 3.0.3 确定性契约治理/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('模拟破坏性字段修改'));
    expect(screen.getByText(/new-required-request-param/)).toBeInTheDocument();
  });

  it('expands 4-Part Minimal Context Packet and intercepts hallucinated fields in AiLoopBoardTab', () => {
    render(
      <WorkbenchProvider>
        <AiLoopBoardTab />
      </WorkbenchProvider>
    );
    fireEvent.click(screen.getAllByText('查看四段式最小上下文')[0]);
    expect(screen.getByText('1. OpenAPI 切片')).toBeInTheDocument();
    fireEvent.click(screen.getByText('4. 实测门控检验'));
    fireEvent.click(screen.getByText('注入幻觉字段测试拦截'));
    expect(screen.getByText(/门控拦截：契约通过率/)).toBeInTheDocument();
    expect(screen.getAllByText(/aiHallucinatedPromoCode/).length).toBeGreaterThan(0);
  });

  it('runs GIS coordinate conversion & 4-check seed audit inside SeedDataPipelineTab', () => {
    render(
      <WorkbenchProvider>
        <SeedDataPipelineTab />
      </WorkbenchProvider>
    );
    expect(screen.getByText(/五步种子数据管道四项一致性审计/)).toBeInTheDocument();
    expect(screen.getByText(/消除偏移/)).toBeInTheDocument();
  });

  it('expands 3-2-1 IaC DR Pack inside DrDrillSimulator', () => {
    render(
      <WorkbenchProvider>
        <DrDrillSimulator />
      </WorkbenchProvider>
    );
    fireEvent.click(screen.getByText(/展开 3-2-1 容灾脚本与一键复现包/));
    expect(screen.getByText('docker-compose.yml')).toBeInTheDocument();
    fireEvent.click(screen.getByText('dr-restore.sh'));
    expect(screen.getByText(/DR-RESTORE/)).toBeInTheDocument();
  });

  it('switches tabs inside EmpiricalStatsLab (Wilcoxon -> SUS -> Crossover)', () => {
    render(
      <WorkbenchProvider>
        <EmpiricalStatsLab />
      </WorkbenchProvider>
    );
    expect(screen.getByText(/对照实验：Manual vs Full RCV/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('SUS 可用性与 Nielsen'));
    expect(screen.getByText(/体验版真实用户 SUS 可用性评估/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('平衡交叉排程器'));
    expect(screen.getByText(/复杂度配对平衡交叉实验排程表/)).toBeInTheDocument();
  });
});
