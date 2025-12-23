
'use client';

import React from 'react';
import { ArrowLeft } from './ui/Icons';
import { SectionData, BlockData, SectionSettings } from '../types';

interface SettingsPanelProps {
  type: 'section' | 'block';
  data: SectionData | BlockData;
  onUpdate: (data: any) => void;
  onBack: () => void;
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({ type, data, onUpdate, onBack }) => {
  
  // Helper to update root properties
  const handleChange = (key: string, val: any) => {
    const current = type === 'section' ? (data as SectionData).settings : (data as BlockData).props;
    onUpdate({ ...current, [key]: val });
  };

  // Helper to update nested properties (e.g., settings.layout.width)
  const handleNestedChange = (group: keyof SectionSettings, key: string, val: any) => {
      const currentSettings = (data as SectionData).settings;
      const currentGroup = currentSettings[group] || {};
      onUpdate({
          ...currentSettings,
          [group]: { ...currentGroup, [key]: val }
      });
  };

  const renderInput = (label: string, value: any, onChange: (val: any) => void, inputType: string = 'text', options: string[] = []) => (
    <div className="mb-4">
        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{label}</label>
        {inputType === 'select' ? (
            <select value={value || ''} onChange={e => onChange(e.target.value)} className="w-full p-2 border rounded text-sm bg-white border-gray-200">
                {options.map(o => <option key={o} value={o}>{o.replace(/-/g, ' ')}</option>)}
            </select>
        ) : inputType === 'textarea' ? (
            <textarea value={value || ''} onChange={e => onChange(e.target.value)} rows={3} className="w-full p-2 border rounded text-sm border-gray-200" />
        ) : inputType === 'color' ? (
            <div className="flex gap-2">
                <input type="color" value={value || '#000000'} onChange={e => onChange(e.target.value)} className="h-9 w-9 p-0 border rounded cursor-pointer" />
                <input type="text" value={value || ''} onChange={e => onChange(e.target.value)} className="flex-1 p-2 border rounded text-sm border-gray-200" />
            </div>
        ) : (
            <input type={inputType} value={value || ''} onChange={e => onChange(e.target.value)} className="w-full p-2 border rounded text-sm border-gray-200" />
        )}
    </div>
  );

  const renderSectionSettings = (settings: SectionSettings) => (
      <>
        {/* 1. LAYOUT GROUP */}
        <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-2 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Layout</div>
        {renderInput('Width', settings.layout?.width, (v) => handleNestedChange('layout', 'width', v), 'select', ['full', 'wide', 'normal', 'narrow'])}
        {renderInput('Min Height (Desktop)', 
            typeof settings.layout?.minHeight === 'object' ? settings.layout.minHeight.desktop : settings.layout?.minHeight, 
            (v) => handleNestedChange('layout', 'minHeight', { ...((settings.layout?.minHeight as any) || {}), desktop: v })
        )}
        {renderInput('Vertical Align', settings.layout?.verticalAlign, (v) => handleNestedChange('layout', 'verticalAlign', v), 'select', ['start', 'center', 'end'])}

        {/* 2. BACKGROUND GROUP */}
        <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-6 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Background</div>
        {renderInput('Type', settings.background?.type, (v) => handleNestedChange('background', 'type', v), 'select', ['color', 'image', 'video', 'none'])}
        
        {(settings.background?.type === 'image' || settings.background?.type === 'video')
            ? renderInput(settings.background?.type === 'video' ? 'Video URL' : 'Image URL', settings.background?.value, (v) => handleNestedChange('background', 'value', v))
            : settings.background?.type !== 'none' && renderInput('Color', settings.background?.value, (v) => handleNestedChange('background', 'value', v), 'color')
        }
        
        {(settings.background?.type === 'image' || settings.background?.type === 'video') && 
            renderInput('Overlay Color', settings.background?.overlay, (v) => handleNestedChange('background', 'overlay', v), 'color')
        }

        {/* 3. SPACING GROUP */}
        <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-6 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Spacing</div>
        <div className="grid grid-cols-2 gap-4">
             {renderInput('Padding Top', 
                typeof settings.spacing?.paddingTop === 'object' ? settings.spacing.paddingTop.desktop : settings.spacing?.paddingTop, 
                (v) => handleNestedChange('spacing', 'paddingTop', parseInt(v)), 'number'
             )}
             {renderInput('Padding Btm', 
                typeof settings.spacing?.paddingBottom === 'object' ? settings.spacing.paddingBottom.desktop : settings.spacing?.paddingBottom, 
                (v) => handleNestedChange('spacing', 'paddingBottom', parseInt(v)), 'number'
             )}
        </div>

        {/* SPECIFIC/LEGACY SETTINGS */}
        {(data as SectionData).type === 'media-text' && (
            <>
                <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-6 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Media Text Options</div>
                {/* Note: In a full refactor, this would move to a Block setting or Layout direction */}
            </>
        )}
      </>
  );

  const renderBlockProps = (props: any, blockType: string) => (
      <>
        {props.text !== undefined && renderInput('Text', props.text, (v) => handleChange('text', v))}
        {props.content !== undefined && renderInput('Content', props.content, (v) => handleChange('content', v), 'textarea')}
        {props.label !== undefined && renderInput('Label', props.label, (v) => handleChange('label', v))}
        
        {/* GROUP SETTINGS */}
        {blockType === 'group' && (
            <>
                <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-2 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Group Layout</div>
                {renderInput('Type', props.layout || 'flex', (v) => handleChange('layout', v), 'select', ['flex', 'grid'])}
                
                {props.layout === 'grid' ? (
                    <>
                        {renderInput('Columns (Desktop)', props.columns?.desktop || 3, (v) => handleChange('columns', { ...props.columns, desktop: parseInt(v) }), 'number')}
                        {renderInput('Columns (Mobile)', props.columns?.mobile || 1, (v) => handleChange('columns', { ...props.columns, mobile: parseInt(v) }), 'number')}
                        {renderInput('Gap', props.gap, (v) => handleChange('gap', parseInt(v)), 'number')}
                    </>
                ) : (
                    <>
                        {renderInput('Direction', props.direction, (v) => handleChange('direction', v), 'select', ['flex-col', 'flex-row'])}
                        {renderInput('Align Items', props.alignItems, (v) => handleChange('alignItems', v), 'select', ['start', 'center', 'end', 'stretch'])}
                        {renderInput('Justify', props.justifyContent, (v) => handleChange('justifyContent', v), 'select', ['start', 'center', 'end', 'space-between'])}
                        {renderInput('Gap', props.gap, (v) => handleChange('gap', parseInt(v)), 'number')}
                    </>
                )}
                {renderInput('Width', props.width, (v) => handleChange('width', v))}
            </>
        )}

        {/* INPUT SETTINGS */}
        {blockType === 'input' && (
            <>
                 <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-2 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Input Options</div>
                 {renderInput('Placeholder', props.placeholder, (v) => handleChange('placeholder', v))}
                 {renderInput('Type', props.inputType, (v) => handleChange('inputType', v), 'select', ['text', 'email', 'number', 'password'])}
            </>
        )}

        <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-6 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Appearance</div>
        
        {blockType !== 'group' && renderInput('Alignment', props.align, (v) => handleChange('align', v), 'select', ['left', 'center', 'right'])}
        {props.color !== undefined && renderInput('Color', props.color, (v) => handleChange('color', v), 'color')}
        
        {blockType === 'heading' && renderInput('Level', props.level, (v) => handleChange('level', v), 'select', ['h1', 'h2', 'h3', 'h4'])}
        {blockType === 'button' && renderInput('Variant', props.variant, (v) => handleChange('variant', v), 'select', ['primary', 'secondary', 'ghost'])}
        
        {(blockType === 'image' || blockType === 'card') && (
            <>
                <div className="bg-gray-50 -mx-5 px-5 py-2 mb-4 mt-6 font-bold text-xs text-gray-600 uppercase border-y border-gray-200">Media</div>
                {renderInput('Image URL', blockType === 'card' ? props.image : props.src, (v) => handleChange(blockType === 'card' ? 'image' : 'src', v))}
                {renderInput('Aspect Ratio', props.aspectRatio, (v) => handleChange('aspectRatio', v))}
            </>
        )}
      </>
  );

  return (
    <div className="h-full flex flex-col bg-white animate-in slide-in-from-left duration-200">
      <div className="flex items-center gap-3 p-4 border-b bg-white z-10">
        <button onClick={onBack} className="p-1.5 hover:bg-gray-100 rounded-md transition-colors text-gray-600">
            <ArrowLeft size={18} />
        </button>
        <div>
             <h2 className="font-semibold text-gray-800 text-sm capitalize">
                 {type === 'section' ? `${(data as SectionData).type.replace('-', ' ')} Settings` : `${(data as BlockData).type} Block`}
             </h2>
             <p className="text-[10px] text-gray-400">ID: {data.id}</p>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
        {type === 'section' 
            ? renderSectionSettings((data as SectionData).settings) 
            : renderBlockProps((data as BlockData).props, (data as BlockData).type)
        }
      </div>
    </div>
  );
};

export default SettingsPanel;
