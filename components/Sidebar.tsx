import React, { useState, ReactNode } from 'react';
import { ProcessedRun, FilterState } from '../types';

interface SidebarProps {
  allRuns: ProcessedRun[];
  runDisplayNames: Record<string, string>;
  setRunDisplayNames: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onUpdateRunTags: (runName: string, newTags: string[]) => void;
  onUpdateRunColor: (runName: string, newColor: string) => void;
  onReset: () => void;
  onEnableLiveRefresh: () => void;
  onGenerateReport: () => void;
  onImportFilters: () => void;
  onExportFilters: () => void;
  onBundleArtifact: () => void;
  isBundling: boolean;
  liveRefreshFileName: string | null;
  filterState: FilterState;
  setFilterState: React.Dispatch<React.SetStateAction<FilterState>>;
  filterOptions: {
      nodes: string[];
      gpus: string[];
      tags: string[];
      lrRange: { min: number; max: number };
      batchSizeRange: { min: number; max: number };
  };
}

const CollapsibleSection: React.FC<{ title: string; children: ReactNode; isOpen: boolean; onToggle: () => void; }> = ({ title, children, isOpen, onToggle }) => (
    <div>
        <button onClick={onToggle} className="w-full flex justify-between items-center text-lg font-bold text-slate-100 mb-3">
            <span>{title}</span>
            <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transform transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
        </button>
        {isOpen && <div className="space-y-3 pl-2 border-l-2 border-slate-700">{children}</div>}
    </div>
);

const RangeSlider: React.FC<{
    label: string;
    min: number;
    max: number;
    value: { min: number; max: number };
    onChange: (newRange: { min: number; max: number }) => void;
    isLog?: boolean;
}> = ({ label, min, max, value, onChange, isLog }) => {
    // Note: A true log slider would require more complex mapping. This is a linear slider for simplicity.
    const step = isLog ? (max - min) / 1000 : 1;
    
    return (
        <div>
            <label className="text-sm font-medium text-slate-300">{label}</label>
            <div className="flex items-center gap-2 mt-1">
                 <input
                    type="range" min={min} max={max} value={value.min} step={step}
                    onChange={(e) => onChange({ ...value, min: Math.min(Number(e.target.value), value.max) })}
                    className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                />
                <input
                    type="range" min={min} max={max} value={value.max} step={step}
                    onChange={(e) => onChange({ ...value, max: Math.max(Number(e.target.value), value.min) })}
                    className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                />
            </div>
            <div className="flex justify-between items-center gap-2 mt-2">
                <input
                    type="number" value={value.min} min={min} max={max} step={step}
                    onChange={(e) => onChange({ ...value, min: Math.min(Number(e.target.value), value.max) })}
                    className="bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-1 text-xs w-full text-center"
                    placeholder="min"
                />
                <span className="text-slate-500">-</span>
                <input
                    type="number" value={value.max} min={min} max={max} step={step}
                    onChange={(e) => onChange({ ...value, max: Math.max(Number(e.target.value), value.min) })}
                    className="bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-1 text-xs w-full text-center"
                    placeholder="max"
                />
            </div>
        </div>
    );
};


const Sidebar: React.FC<SidebarProps> = (props) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isEditingNames, setIsEditingNames] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const {
    allRuns, runDisplayNames, setRunDisplayNames, onUpdateRunTags, onUpdateRunColor, onReset, 
    onEnableLiveRefresh, onGenerateReport, onImportFilters, onExportFilters,
    onBundleArtifact, isBundling, liveRefreshFileName, filterState, setFilterState, filterOptions
  } = props;

  const visibleRunsInManager = filterState.visibility.runs.filter(vr => allRuns.some(ar => ar.name === vr.id));

  const handleSelectionChange = (runId: string) => {
    setFilterState(prev => ({
      ...prev,
      visibility: {
        runs: prev.visibility.runs.map(r => r.id === runId ? { ...r, visible: !r.visible } : r),
      }
    }));
  };
  
  const handleSelectAll = () => {
    const areAllVisible = visibleRunsInManager.every(r => r.visible);
    setFilterState(prev => ({
      ...prev,
      visibility: {
        runs: prev.visibility.runs.map(r => ({ ...r, visible: !areAllVisible }))
      }
    }));
  };
  
  const handleUpdateFilters = <K extends keyof FilterState['filters']>(key: K, value: FilterState['filters'][K]) => {
      setFilterState(prev => ({ ...prev, filters: { ...prev.filters, [key]: value } }));
  };

  const handleCheckboxFilterChange = (key: 'nodes' | 'gpus' | 'tags', value: string) => {
      const currentArray = filterState.filters[key];
      const newArray = currentArray.includes(value) ? currentArray.filter(v => v !== value) : [...currentArray, value];
      handleUpdateFilters(key, newArray as any);
  };
  
  const handleToggleSection = (sectionName: string) => {
    setFilterState(prev => {
        const expanded = { ...prev.ui.sidebar.expanded };
        expanded[sectionName] = !expanded[sectionName];
        return { ...prev, ui: { ...prev.ui, sidebar: { ...prev.ui.sidebar, expanded } } };
    });
  };
  
  const selectedRunIds = new Set(filterState.visibility.runs.filter(r => r.visible).map(r => r.id));

  const handleAddTags = () => {
    if (!tagInput.trim() || selectedRunIds.size === 0) return;
    const newTags = tagInput.split(',').map(t => t.trim().replace(/ /g, '-')).filter(Boolean);
    if (newTags.length === 0) return;

    allRuns.forEach(run => {
      if (selectedRunIds.has(run.name)) {
        const currentTags = [
            ...run.tags,
            ...(run.hyperparameters.node ? [`node:${run.hyperparameters.node}`] : []),
            ...(run.hyperparameters.gpu ? [`gpu:${run.hyperparameters.gpu}`] : [])
        ];
        const updatedTags = Array.from(new Set([...currentTags, ...newTags]));
        onUpdateRunTags(run.name, updatedTags);
      }
    });
    setTagInput('');
  };

  if (isCollapsed) {
    return (
      <aside className="bg-slate-800/50 p-2 flex flex-col items-center border-r border-slate-700/50">
        <button onClick={() => setIsCollapsed(false)} className="text-slate-400 hover:text-sky-400 p-2" title="Expand Sidebar">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-full max-w-xs bg-slate-800/50 p-4 flex flex-col border-r border-slate-700/50 space-y-4 overflow-y-auto">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-slate-100">Controls</h2>
        <button onClick={() => setIsCollapsed(true)} className="text-slate-400 hover:text-sky-400 p-2 -mr-2" title="Collapse Sidebar">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
        </button>
      </div>
      
      {/* --- Actions --- */}
      <div className="space-y-2 border-b border-slate-700/50 pb-4">
         <div className="grid grid-cols-2 gap-2">
            <button onClick={onImportFilters} className="w-full bg-slate-600 hover:bg-slate-700 text-white font-bold py-2 px-3 rounded-lg text-sm">Import Preset</button>
            <button onClick={onExportFilters} className="w-full bg-slate-600 hover:bg-slate-700 text-white font-bold py-2 px-3 rounded-lg text-sm">Export Preset</button>
         </div>
         <button onClick={onGenerateReport} className="w-full bg-sky-600 hover:bg-sky-700 text-white font-bold py-2 px-4 rounded-lg">Generate Report</button>
         <button onClick={onBundleArtifact} disabled={isBundling} className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded-lg flex items-center justify-center gap-2 disabled:bg-amber-800 disabled:cursor-not-allowed">
            {isBundling ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                Bundling...
              </>
            ) : 'Bundle Artifact'}
         </button>
         <button onClick={onEnableLiveRefresh} disabled={!!liveRefreshFileName} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg disabled:bg-green-800 disabled:cursor-not-allowed">{liveRefreshFileName ? `Live: On` : 'Enable Live Refresh'}</button>
         <button onClick={onReset} className="w-full bg-slate-600 hover:bg-slate-700 text-white font-bold py-2 px-4 rounded-lg">Load Another</button>
      </div>

      {/* --- Run Filters --- */}
      <div className="space-y-4 border-b border-slate-700/50 pb-4">
        <h3 className="text-xl font-bold text-slate-100">Run Filters</h3>
        <input type="text" value={filterState.filters.search} onChange={e => handleUpdateFilters('search', e.target.value)} placeholder="Search runs or tags..." className="w-full bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-2 text-sm focus:ring-sky-500 focus:border-sky-500"/>
        
        {filterOptions.nodes.length > 0 && <CollapsibleSection title="Node" isOpen={!!filterState.ui.sidebar.expanded['Node']} onToggle={() => handleToggleSection('Node')}>
            {filterOptions.nodes.map(node => <label key={node} className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={filterState.filters.nodes.includes(node)} onChange={() => handleCheckboxFilterChange('nodes', node)} className="h-4 w-4 rounded bg-slate-700 border-slate-500 text-sky-500 focus:ring-sky-600"/>{node}</label>)}
        </CollapsibleSection>}
        
        {filterOptions.gpus.length > 0 && <CollapsibleSection title="GPU" isOpen={!!filterState.ui.sidebar.expanded['GPU']} onToggle={() => handleToggleSection('GPU')}>
            {filterOptions.gpus.map(gpu => <label key={gpu} className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={filterState.filters.gpus.includes(gpu)} onChange={() => handleCheckboxFilterChange('gpus', gpu)} className="h-4 w-4 rounded bg-slate-700 border-slate-500 text-sky-500 focus:ring-sky-600"/>{gpu}</label>)}
        </CollapsibleSection>}

        {filterOptions.lrRange.min < filterOptions.lrRange.max && <CollapsibleSection title="Learning Rate" isOpen={!!filterState.ui.sidebar.expanded['Learning Rate']} onToggle={() => handleToggleSection('Learning Rate')}>
            <RangeSlider label="Learning Rate" min={filterOptions.lrRange.min} max={filterOptions.lrRange.max} value={filterState.filters.learningRate} onChange={val => handleUpdateFilters('learningRate', val)} isLog />
        </CollapsibleSection>}
        
        {filterOptions.batchSizeRange.min < filterOptions.batchSizeRange.max && <CollapsibleSection title="Batch Size" isOpen={!!filterState.ui.sidebar.expanded['Batch Size']} onToggle={() => handleToggleSection('Batch Size')}>
            <RangeSlider label="Batch Size" min={filterOptions.batchSizeRange.min} max={filterOptions.batchSizeRange.max} value={filterState.filters.batchSize} onChange={val => handleUpdateFilters('batchSize', val)} />
        </CollapsibleSection>}
        
        {filterOptions.tags.length > 0 && <CollapsibleSection title="Tags" isOpen={!!filterState.ui.sidebar.expanded['Tags']} onToggle={() => handleToggleSection('Tags')}>
            <div className="flex flex-wrap gap-2">
                {filterOptions.tags.map(tag => <button key={tag} onClick={() => handleCheckboxFilterChange('tags', tag)} className={`text-xs font-medium px-3 py-1 rounded-full border ${filterState.filters.tags.includes(tag) ? 'bg-sky-500 border-sky-400 text-white' : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'}`}>{tag}</button>)}
            </div>
        </CollapsibleSection>}
      </div>

      {/* --- Run Manager --- */}
      <div>
        <div className="flex justify-between items-center mb-3">
            <h3 className="text-xl font-bold text-slate-100">Run Manager</h3>
            <button onClick={() => setIsEditingNames(p => !p)} className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-1 px-3 rounded-lg text-sm">{isEditingNames ? 'Save' : 'Edit'}</button>
        </div>
        <div className="flex flex-col gap-2">
            <label className="flex items-center space-x-2 cursor-pointer p-2 rounded-md hover:bg-slate-700 text-sm font-medium"><input type="checkbox" checked={visibleRunsInManager.length > 0 && visibleRunsInManager.every(r => r.visible)} onChange={handleSelectAll} className="h-4 w-4 rounded bg-slate-700 border-slate-500 text-sky-500 focus:ring-sky-600"/><span>(De)select All Visible</span></label>
           {allRuns.map((run) => (
              <div key={run.name} className="p-2 rounded-md hover:bg-slate-700/50 text-sm">
                <div className="flex items-center space-x-2">
                  <input type="checkbox" checked={filterState.visibility.runs.find(r => r.id === run.name)?.visible ?? false} onChange={() => handleSelectionChange(run.name)} className="h-4 w-4 rounded bg-slate-700 border-slate-500 text-sky-500"/>
                  <label className="relative w-4 h-4 rounded-full cursor-pointer block flex-shrink-0" style={{ backgroundColor: run.color }} title={`Change color for ${run.displayName}`}>
                      <input 
                          type="color"
                          value={run.color}
                          onChange={(e) => onUpdateRunColor(run.name, e.target.value)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                  </label>
                  {isEditingNames ? (
                      <input type="text" value={runDisplayNames[run.name] || ''} onChange={(e) => setRunDisplayNames(prev => ({...prev, [run.name]: e.target.value}))} className="bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-1 text-xs font-mono w-full min-w-0"/>
                  ) : (
                      <span className="text-slate-300 font-mono text-xs truncate" title={runDisplayNames[run.name]}>{runDisplayNames[run.name]}</span>
                  )}
                </div>
              </div>
            ))}
        </div>
         <div className="mt-4">
             <h3 className="text-lg font-bold text-slate-100 mb-2">Tag Selected Runs</h3>
             <div className="flex gap-2">
                <input type="text" value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddTags()} placeholder="tag, node:dgx, gpu:a100..." className="bg-slate-900 text-slate-200 border border-slate-600 rounded-md p-2 text-sm w-full" disabled={selectedRunIds.size === 0}/>
                <button onClick={handleAddTags} disabled={selectedRunIds.size === 0} className="bg-sky-600 hover:bg-sky-700 text-white font-bold py-2 px-3 rounded-lg text-sm disabled:bg-slate-600">Add</button>
             </div>
         </div>
      </div>
    </aside>
  );
};

export default Sidebar;