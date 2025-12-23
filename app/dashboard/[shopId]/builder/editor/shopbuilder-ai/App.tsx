
'use client';

import React, { useState, useEffect } from 'react';
import { 
    LayoutTemplate, ImageIcon, Type, Columns, 
    Plus, Trash2, Eye, Save, Monitor, Smartphone, Settings, GripVertical, Undo2, Redo2,
    ChevronRight, ChevronDown, Box, Heading, MousePointerClick, FolderOpen, Mail,
    List, Star, Tag, HelpCircle, Megaphone, MoveVertical, X
} from './components/ui/Icons';
import { SectionData, SectionType, SidebarView, BlockType, BlockData, SectionSettings } from './types';

// Components
import HeroSection from './components/sections/HeroSection';
import MediaTextSection from './components/sections/MediaTextSection';
import GallerySection from './components/sections/GallerySection';
import NewsletterSection from './components/sections/NewsletterSection';
import RichTextSection from './components/sections/RichTextSection';
import FeaturesSection from './components/sections/FeaturesSection';
import TestimonialsSection from './components/sections/TestimonialsSection';
import PricingSection from './components/sections/PricingSection';
import FAQSection from './components/sections/FAQSection';
import CTASection from './components/sections/CTASection';
import SpacerSection from './components/sections/SpacerSection';

import SettingsPanel from './components/SettingsPanel';

// --- HELPER TO GENERATE ID ---
const generateId = (prefix: string) => `${prefix}_${Math.random().toString(36).substr(2, 5)}`;

// --- DEFAULT SETTINGS FACTORY ---
const createDefaultSettings = (): SectionSettings => ({
    layout: { width: 'wide', gap: 4 },
    background: { type: 'color', value: '#ffffff' },
    spacing: { paddingTop: 16, paddingBottom: 16, marginTop: 0, marginBottom: 0 }
});

// --- INITIAL DATA ---
const INITIAL_SECTIONS: SectionData[] = [
  { 
    id: 'sec_hero', 
    type: 'hero', 
    settings: { 
      layout: { width: 'full', minHeight: { desktop: '80vh', mobile: '60vh' }, verticalAlign: 'center' },
      background: { type: 'image', value: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8', overlay: 'rgba(0,0,0,0.4)' },
      spacing: { paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0 }
    },
    blocks: [
        {
            id: 'grp_hero_content',
            type: 'group',
            props: { alignItems: 'center', justifyContent: 'center', width: '100%' },
            children: [
                { id: 'b_hero_img', type: 'image', props: { src: 'https://cdn-icons-png.flaticon.com/512/3144/3144456.png', width: '80px', aspectRatio: '1/1' } },
                { id: 'b_h1', type: 'heading', props: { text: 'Summer 2025', level: 'h1', align: 'center', color: '#fff' } },
                { id: 'b_txt', type: 'text', props: { content: 'Minimalist styles for maximum comfort.', size: 'lg', align: 'center', color: '#f3f4f6' } },
                { id: 'b_btn', type: 'button', props: { label: 'Shop Collection', variant: 'primary', align: 'center' } }
            ]
        }
    ]
  },
  {
      id: 'sec_rich_text',
      type: 'rich-text',
      settings: { 
          layout: { width: 'narrow' },
          background: { type: 'color', value: '#ffffff' },
          spacing: { paddingTop: 20, paddingBottom: 20, marginTop: 0, marginBottom: 0 }
      },
      blocks: [
          { id: 'rt_h2', type: 'heading', props: { text: 'About Our Brand', level: 'h2', align: 'center', color: '#111' } },
          { id: 'rt_txt', type: 'text', props: { content: 'We believe in quality, sustainability, and timeless design. Our mission is to provide you with the best products while minimizing our environmental impact.', align: 'center', color: '#4b5563' } }
      ]
  }
];

const App = () => {
  const [history, setHistory] = useState<SectionData[][]>([INITIAL_SECTIONS]);
  const [currentStep, setCurrentStep] = useState(0);
  const sections = history[currentStep];

  const [savedState, setSavedState] = useState<SectionData[]>(INITIAL_SECTIONS);
  const hasUnsavedChanges = sections !== savedState;

  // Selection
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  // UI State
  const [sidebarView, setSidebarView] = useState<SidebarView>('list');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set(['sec_hero', 'grp_hero_content']));
  const [isMobileView, setIsMobileView] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  
  // Menu State
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  
  // DRAG & DROP STATE
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<'above' | 'below' | null>(null);

  const selectedSection = sections.find(s => s.id === selectedId);
  
  // Recursive Find for Selected Block
  const findBlockInTree = (blocks: BlockData[], id: string): BlockData | undefined => {
      for (const b of blocks) {
          if (b.id === id) return b;
          if (b.children) {
              const found = findBlockInTree(b.children, id);
              if (found) return found;
          }
      }
      return undefined;
  };
  
  const selectedBlockSection = sections.find(s => findBlockInTree(s.blocks, selectedId || '') !== undefined);
  const selectedBlock = selectedBlockSection ? findBlockInTree(selectedBlockSection.blocks, selectedId || '') : undefined;

  // --- SCROLL TO VIEW LOGIC ---
  useEffect(() => {
    if (selectedId && !isPreview) {
        const element = document.getElementById(selectedId);
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
  }, [selectedId, isPreview]);

  // --- CLICK OUTSIDE TO CLOSE MENUS ---
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if ((event.target as HTMLElement).closest('.add-menu-container') === null) {
            setActiveMenuId(null);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- HISTORY LOGIC ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey) {
            if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } 
            else if (e.key === 'y') { e.preventDefault(); redo(); }
            else if (e.key === 's') { e.preventDefault(); handleSave(); }
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep, history, savedState, sections]);

  const modifySections = (newSections: SectionData[]) => {
      const newHistory = history.slice(0, currentStep + 1);
      newHistory.push(newSections);
      setHistory(newHistory);
      setCurrentStep(newHistory.length - 1);
  };

  const undo = () => currentStep > 0 && setCurrentStep(prev => prev - 1);
  const redo = () => currentStep < history.length - 1 && setCurrentStep(prev => prev + 1);

  // --- ACTIONS ---
  const handleSelect = (id: string, view: SidebarView = 'edit') => {
      if(isPreview) return;
      setSelectedId(id);
      setSidebarView(view);
      
      const newExpanded = new Set(expandedItems);
      const findPath = (items: (SectionData | BlockData)[], targetId: string, path: string[]): boolean => {
          for(const item of items) {
              if (item.id === targetId) return true;
              const children = (item as SectionData).blocks || (item as BlockData).children;
              if (children) {
                  path.push(item.id);
                  if (findPath(children, targetId, path)) return true;
                  path.pop();
              }
          }
          return false;
      }
      
      const path: string[] = [];
      if (findPath(sections, id, path)) {
          path.forEach(pid => newExpanded.add(pid));
          setExpandedItems(newExpanded);
      } else {
         if(!newExpanded.has(id)) newExpanded.add(id);
         setExpandedItems(newExpanded);
      }
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setExpandedItems(prev => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
      });
  };

  const toggleMenu = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setActiveMenuId(prev => prev === id ? null : id);
  };

  const updateSection = (id: string, newSettings: any) => {
    modifySections(sections.map(s => s.id === id ? { ...s, settings: newSettings } : s));
  };

  const updateBlock = (blockId: string, newProps: any) => {
      const updateInTree = (blocks: BlockData[]): BlockData[] => {
          return blocks.map(b => {
              if (b.id === blockId) return { ...b, props: newProps };
              if (b.children) return { ...b, children: updateInTree(b.children) };
              return b;
          });
      };
      modifySections(sections.map(s => ({ ...s, blocks: updateInTree(s.blocks) })));
  };

  const addSection = (type: SectionType) => {
    const newSection: SectionData = {
      id: generateId('sec'),
      type,
      settings: createDefaultSettings(),
      blocks: []
    };
    
    // Customize defaults based on type
    if(type === 'hero') {
        newSection.settings.layout = { width: 'full', minHeight: { desktop: '70vh', mobile: '50vh' } };
        newSection.settings.background = { type: 'color', value: '#222' };
        newSection.blocks = [{
            id: generateId('grp'), type: 'group', props: { alignItems: 'center', justifyContent: 'center' },
            children: [
                { id: generateId('b'), type: 'heading', props: { text: 'New Hero', color: '#fff', align: 'center', level: 'h1' } },
                { id: generateId('b'), type: 'button', props: { label: 'Call to Action', variant: 'primary', align: 'center' } }
            ]
        }];
    } else if (type === 'media-text') {
        newSection.settings.layout.width = 'wide';
        newSection.blocks = [
          { id: generateId('b_img'), type: 'image', props: { src: 'https://picsum.photos/600/400', aspectRatio: '4/3' } },
          { id: generateId('grp_txt'), type: 'group', props: { alignItems: 'start', justifyContent: 'center', gap: 4 }, children: [
             { id: generateId('b'), type: 'heading', props: { text: 'Image with Text', level: 'h2', align: 'left' } },
             { id: generateId('b'), type: 'text', props: { content: 'Pair text with an image.', align: 'left' } },
             { id: generateId('b'), type: 'button', props: { label: 'Learn More', variant: 'secondary', align: 'left' } }
          ]}
        ];
    } else if (type === 'gallery') {
        newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'Gallery Title', level: 'h2', align: 'center' } },
            { 
                id: generateId('grp'), type: 'group', props: { layout: 'grid', columns: { desktop: 3, mobile: 1 }, gap: 4, width: '100%' },
                children: [
                    { id: generateId('card'), type: 'card', props: { heading: 'Item 1', image: 'https://picsum.photos/400/400' } },
                    { id: generateId('card'), type: 'card', props: { heading: 'Item 2', image: 'https://picsum.photos/401/400' } }
                ]
            }
        ];
    } else if (type === 'features') {
        newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'Our Features', level: 'h2', align: 'center' } },
            {
                id: generateId('grp'), type: 'group', props: { layout: 'grid', columns: { desktop: 3, mobile: 1 }, gap: 8, width: '100%' },
                children: [1,2,3].map(i => ({
                    id: generateId('grp_feat'), type: 'group' as BlockType, props: { alignItems: 'center', gap: 2 },
                    children: [
                        { id: generateId('img'), type: 'image' as BlockType, props: { src: `https://picsum.photos/100/100?r=${i}`, aspectRatio: '1/1', width: '60px' } },
                        { id: generateId('h'), type: 'heading' as BlockType, props: { text: 'Feature ' + i, level: 'h4', align: 'center' } },
                        { id: generateId('t'), type: 'text' as BlockType, props: { content: 'Short description.', align: 'center' } }
                    ]
                }))
            }
        ];
    } else if (type === 'testimonials') {
        newSection.settings.background = { type: 'color', value: '#f9fafb' };
        newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'What People Say', level: 'h2', align: 'center' } },
            {
                id: generateId('grp'), type: 'group', props: { layout: 'grid', columns: { desktop: 3, mobile: 1 }, gap: 6, width: '100%' },
                children: [1,2,3].map(i => ({
                    id: generateId('card'), type: 'card' as BlockType, props: { heading: 'Customer ' + i, content: '"Amazing service and quality!"', image: undefined }
                }))
            }
        ];
    } else if (type === 'pricing') {
         newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'Pricing Plans', level: 'h2', align: 'center' } },
            {
                id: generateId('grp'), type: 'group', props: { layout: 'grid', columns: { desktop: 3, mobile: 1 }, gap: 6, width: '100%' },
                children: [
                    { id: generateId('card'), type: 'card' as BlockType, props: { heading: 'Basic', content: '$10/mo\nIncludes basic features.', buttonLabel: 'Choose Plan' } },
                    { id: generateId('card'), type: 'card' as BlockType, props: { heading: 'Pro', content: '$29/mo\nIncludes pro features.', buttonLabel: 'Choose Plan' } },
                    { id: generateId('card'), type: 'card' as BlockType, props: { heading: 'Enterprise', content: '$99/mo\nAll features included.', buttonLabel: 'Contact Us' } }
                ]
            }
        ];
    } else if (type === 'faq') {
        newSection.settings.background = { type: 'color', value: '#f9fafb' };
        newSection.blocks = [
             { id: generateId('h'), type: 'heading', props: { text: 'Frequently Asked Questions', level: 'h2', align: 'center' } },
             {
                 id: generateId('grp'), type: 'group', props: { direction: 'flex-col', gap: 4, width: '100%' },
                 children: [1,2,3].map(i => ({
                     id: generateId('grp_q'), type: 'group' as BlockType, props: { alignItems: 'start', padding: 4, background: { value: '#f3f4f6' } },
                     children: [
                         { id: generateId('h'), type: 'heading' as BlockType, props: { text: 'Question ' + i + '?', level: 'h4' } },
                         { id: generateId('t'), type: 'text' as BlockType, props: { content: 'Answer to the question goes here.' } }
                     ]
                 }))
             }
        ];
    } else if (type === 'cta') {
        newSection.settings.background = { type: 'color', value: '#2563eb' };
        newSection.settings.spacing = { paddingTop: 24, paddingBottom: 24, marginTop: 0, marginBottom: 0 };
        newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'Ready to get started?', level: 'h2', align: 'center', color: '#fff' } },
            { id: generateId('t'), type: 'text', props: { content: 'Join thousands of satisfied customers today.', align: 'center', color: '#e5e7eb' } },
            { id: generateId('btn'), type: 'button', props: { label: 'Get Started Now', variant: 'secondary', align: 'center' } }
        ];
    } else if (type === 'spacer') {
        newSection.settings.layout.minHeight = { desktop: '50px', mobile: '30px' };
    } else if (type === 'rich-text') {
        newSection.settings.layout.width = 'narrow';
        newSection.blocks = [
             { id: generateId('h'), type: 'heading', props: { text: 'Talk about your brand', level: 'h2', align: 'center' } },
             { id: generateId('t'), type: 'text', props: { content: 'Share information about your brand with your customers.', align: 'center' } }
        ];
    } else if (type === 'newsletter') {
        newSection.settings.background = { type: 'color', value: '#1f2937' };
        newSection.blocks = [
            { id: generateId('h'), type: 'heading', props: { text: 'Subscribe', level: 'h2', align: 'center', color: '#fff' } },
            { id: generateId('grp'), type: 'group', props: { direction: 'flex-row', alignItems: 'center', justifyContent: 'center', gap: 2, width: '100%' }, children: [
                { id: generateId('inp'), type: 'input', props: { placeholder: 'Email' } },
                { id: generateId('btn'), type: 'button', props: { label: 'Submit', variant: 'primary' } }
            ]}
        ];
    }

    modifySections([...sections, newSection]);
    setExpandedItems(prev => new Set(prev).add(newSection.id));
    handleSelect(newSection.id);
    setActiveMenuId(null);
  };

  const addBlock = (parentId: string, type: BlockType) => {
      const newBlock: BlockData = { id: generateId('b'), type, props: { text: 'New Block' } };
      if (type === 'group') newBlock.children = [];
      if (type === 'heading') newBlock.props = { text: 'Heading', level: 'h2', align: 'left' };
      if (type === 'button') newBlock.props = { label: 'Button', variant: 'primary', align: 'left' };
      if (type === 'image') newBlock.props = { src: 'https://picsum.photos/600/400', aspectRatio: '16/9' };
      if (type === 'input') newBlock.props = { placeholder: 'Input...' };
      if (type === 'card') newBlock.props = { heading: 'Card Title', content: 'Card content', buttonLabel: 'Action' };
      
      const insertInTree = (items: BlockData[]): BlockData[] => {
          if (items.some(i => i.id === parentId)) {
               return items.map(i => i.id === parentId ? { ...i, children: [...(i.children || []), newBlock] } : i);
          }
          return items.map(i => i.children ? { ...i, children: insertInTree(i.children) } : i);
      };
      
      // Check section parent
      const sectionIndex = sections.findIndex(s => s.id === parentId);
      if (sectionIndex !== -1) {
          const newSections = [...sections];
          newSections[sectionIndex] = { ...newSections[sectionIndex], blocks: [...newSections[sectionIndex].blocks, newBlock] };
          modifySections(newSections);
          handleSelect(newBlock.id);
      } else {
         modifySections(sections.map(s => ({ ...s, blocks: insertInTree(s.blocks) })));
         handleSelect(newBlock.id);
         setExpandedItems(prev => new Set(prev).add(parentId));
      }
      setActiveMenuId(null);
  };

  const deleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sections.some(s => s.id === id)) {
        modifySections(sections.filter(s => s.id !== id));
        if (selectedId === id) { setSelectedId(null); setSidebarView('list'); }
        return;
    }
    const deleteInTree = (blocks: BlockData[]): BlockData[] => {
        return blocks.filter(b => b.id !== id).map(b => ({ ...b, children: b.children ? deleteInTree(b.children) : undefined }));
    };
    modifySections(sections.map(s => ({ ...s, blocks: deleteInTree(s.blocks) })));
    if (selectedId === id) setSelectedId(null);
  };

  const handleSave = () => {
      if (!hasUnsavedChanges) return;
      console.log("Saving page data:", JSON.stringify({ sections }, null, 2));
      setSavedState(sections);
  };

  // ... (Drag & Drop Logic reused from previous state)
  const handleDragStart = (e: React.DragEvent, id: string) => {
      e.stopPropagation();
      setDraggedItemId(id);
      e.dataTransfer.effectAllowed = 'move';
  };
  const handleDragOver = (e: React.DragEvent, id: string) => {
      e.preventDefault(); e.stopPropagation();
      if (draggedItemId === id) return;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const pos = e.clientY < midY ? 'above' : 'below';
      setDragOverId(id); setDropPosition(pos);
  };
  const handleDragLeave = () => { setDragOverId(null); setDropPosition(null); };
  const handleDrop = (e: React.DragEvent, targetId: string) => {
      e.preventDefault(); e.stopPropagation();
      if (!draggedItemId || draggedItemId === targetId) { setDragOverId(null); return; }
      const draggedSectionIdx = sections.findIndex(s => s.id === draggedItemId);
      const targetSectionIdx = sections.findIndex(s => s.id === targetId);

      if (draggedSectionIdx !== -1 && targetSectionIdx !== -1) {
          const newSections = [...sections];
          const [removed] = newSections.splice(draggedSectionIdx, 1);
          let insertIndex = targetSectionIdx;
          if (draggedSectionIdx < targetSectionIdx) insertIndex--;
          if (dropPosition === 'below') insertIndex++;
          newSections.splice(insertIndex, 0, removed);
          modifySections(newSections);
      } else {
          // Block Logic
          const moveBlockInTree = (blocks: BlockData[]): BlockData[] => {
            const draggedIdx = blocks.findIndex(b => b.id === draggedItemId);
            const targetIdx = blocks.findIndex(b => b.id === targetId);
            if (draggedIdx !== -1 && targetIdx !== -1) {
                const newBlocks = [...blocks];
                const [removed] = newBlocks.splice(draggedIdx, 1);
                let insertAt = targetIdx;
                if (draggedIdx < targetIdx) insertAt--;
                if (dropPosition === 'below') insertAt++;
                newBlocks.splice(insertAt, 0, removed);
                return newBlocks;
            }
            return blocks.map(b => {
                if(b.children) return { ...b, children: moveBlockInTree(b.children) };
                return b;
            });
          };
          const newSections = sections.map(s => {
             const draggedIdx = s.blocks.findIndex(b => b.id === draggedItemId);
             const targetIdx = s.blocks.findIndex(b => b.id === targetId);
             if (draggedIdx !== -1 && targetIdx !== -1) {
                 const newBlocks = [...s.blocks];
                 const [removed] = newBlocks.splice(draggedIdx, 1);
                 let insertAt = targetIdx;
                 if (draggedIdx < targetIdx) insertAt--;
                 if (dropPosition === 'below') insertAt++;
                 newBlocks.splice(insertAt, 0, removed);
                 return { ...s, blocks: newBlocks };
             }
             return { ...s, blocks: moveBlockInTree(s.blocks) };
          });
          modifySections(newSections);
      }
      setDragOverId(null); setDropPosition(null); setDraggedItemId(null);
  };

  const renderSection = (section: SectionData) => {
    const commonProps = {
        data: section,
        isSelected: selectedId === section.id,
        selectedBlockId: selectedId,
        onSectionClick: () => handleSelect(section.id),
        onBlockClick: (bid: string) => handleSelect(bid),
        isMobileView: isMobileView
    };

    switch (section.type) {
        case 'hero': return <HeroSection {...commonProps} />;
        case 'media-text': return <MediaTextSection {...commonProps} />;
        case 'gallery': return <GallerySection {...commonProps} />;
        case 'newsletter': return <NewsletterSection {...commonProps} />;
        case 'rich-text': return <RichTextSection {...commonProps} />;
        case 'features': return <FeaturesSection {...commonProps} />;
        case 'testimonials': return <TestimonialsSection {...commonProps} />;
        case 'pricing': return <PricingSection {...commonProps} />;
        case 'faq': return <FAQSection {...commonProps} />;
        case 'cta': return <CTASection {...commonProps} />;
        case 'spacer': return <SpacerSection {...commonProps} />;
        default: return <div className="p-4 bg-red-50 text-red-500">Unknown: {section.type}</div>;
    }
  };

  const getIconForType = (type: string) => {
      switch(type) {
          case 'hero': return <LayoutTemplate size={14} />;
          case 'media-text': return <ImageIcon size={14} />;
          case 'gallery': return <Columns size={14} />;
          case 'group': return <FolderOpen size={13} />;
          case 'heading': return <Heading size={13} />;
          case 'text': return <Type size={13} />;
          case 'button': return <MousePointerClick size={13} />;
          case 'image': return <ImageIcon size={13} />;
          case 'card': return <Box size={13} />;
          case 'newsletter': return <Mail size={13} />;
          case 'features': return <List size={14} />;
          case 'testimonials': return <Star size={14} />;
          case 'pricing': return <Tag size={14} />;
          case 'faq': return <HelpCircle size={14} />;
          case 'cta': return <Megaphone size={14} />;
          case 'spacer': return <MoveVertical size={14} />;
          default: return <Box size={13} />;
      }
  };

  const availableSections: SectionType[] = [
      'hero', 'media-text', 'features', 'gallery', 'testimonials', 
      'pricing', 'faq', 'cta', 'newsletter', 'rich-text', 'spacer'
  ];

  // --- RECURSIVE SIDEBAR RENDERER ---
  const renderBlockTree = (blocks: BlockData[], depth = 0) => {
      return blocks.map(block => {
          const isExpanded = expandedItems.has(block.id);
          const isSelected = selectedId === block.id;
          const hasChildren = block.type === 'group'; 
          
          return (
              <div key={block.id}
                   draggable
                   onDragStart={(e) => handleDragStart(e, block.id)}
                   onDragOver={(e) => handleDragOver(e, block.id)}
                   onDragLeave={handleDragLeave}
                   onDrop={(e) => handleDrop(e, block.id)}
                   className="relative"
              >
                  {/* Drop Indicator */}
                  {dragOverId === block.id && (
                      <div className={`absolute left-0 right-0 h-0.5 bg-blue-500 z-50 pointer-events-none ${dropPosition === 'above' ? 'top-0' : 'bottom-0'}`} />
                  )}

                  {/* BLOCK ROW */}
                  <div 
                      onClick={(e) => { e.stopPropagation(); handleSelect(block.id); }}
                      className={`group/block flex items-center gap-2 py-2 text-xs cursor-pointer border-l-2 relative select-none
                          ${isSelected ? 'border-blue-500 bg-blue-50/50 text-blue-700' : 'border-transparent hover:bg-gray-100 text-gray-600'}
                      `}
                      // Increased Padding for Visual Hierarchy
                      style={{ paddingLeft: `${(depth + 1) * 24}px`, paddingRight: '8px' }}
                  >
                      {/* Hierarchical Line Guide */}
                      {depth > 0 && <div className="absolute left-[8px] top-0 bottom-0 w-px bg-gray-200" style={{ left: `${(depth) * 24 - 12}px` }}></div>}

                      {hasChildren && (
                          <div onClick={(e) => toggleExpand(block.id, e)} className="p-0.5 hover:bg-black/5 rounded cursor-pointer -ml-4 z-10">
                              {isExpanded ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
                          </div>
                      )}
                      
                      <div className="text-gray-400 cursor-grab active:cursor-grabbing"><GripVertical size={10}/></div>
                      <span className="opacity-70">{getIconForType(block.type)}</span>
                      <span className="flex-1 truncate capitalize">{block.type}</span>
                      
                      {/* Add Button for Groups (Contextual Click) */}
                      {block.type === 'group' && (
                        <div className="relative group/add add-menu-container">
                            <button onClick={(e) => toggleMenu(block.id, e)} className="p-1 hover:bg-blue-100 text-blue-500 rounded mr-1">
                                <Plus size={11} />
                            </button>
                            {/* MENU DROPDOWN */}
                            {activeMenuId === block.id && (
                                <div className="absolute right-0 top-full mt-1 bg-white shadow-xl border rounded-md p-1 z-50 min-w-[140px] animate-in fade-in zoom-in-95 duration-100 origin-top-right">
                                    <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase border-b mb-1">Add Block</div>
                                    {['heading', 'text', 'button', 'image', 'input', 'card', 'group'].map(bt => (
                                        <button key={bt} onClick={(e) => { e.stopPropagation(); addBlock(block.id, bt as BlockType); }} className="block w-full text-left px-2 py-1.5 text-[11px] hover:bg-blue-50 text-gray-700 rounded capitalize">
                                            {getIconForType(bt)} <span className="ml-1">{bt}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                      )}

                      <button onClick={(e) => deleteItem(block.id, e)} className="opacity-0 group-hover/block:opacity-100 p-1 hover:bg-red-100 text-red-400 rounded">
                          <Trash2 size={11} />
                      </button>
                  </div>
                  
                  {/* Render Children */}
                  {hasChildren && isExpanded && (
                      <div className="relative">
                           {/* Vertical connector line for children */}
                           <div className="absolute top-0 bottom-0 border-l border-gray-200" style={{ left: `${(depth + 1) * 24 + 10}px` }}></div>
                           
                           {/* Children Blocks */}
                           {block.children && renderBlockTree(block.children, depth + 1)}

                           {/* Indented "Add Block" Row for Groups */}
                           <div 
                                className="flex items-center gap-2 py-1.5 cursor-pointer hover:bg-gray-50 text-blue-600/80 hover:text-blue-600 transition-colors relative"
                                style={{ paddingLeft: `${(depth + 2) * 24}px` }}
                                onClick={(e) => toggleMenu(block.id, e)} // Re-use the group menu trigger
                           >
                               <div className="absolute left-[8px] top-0 bottom-1/2 w-px bg-gray-200" style={{ left: `${(depth + 1) * 24 + 10}px` }}></div>
                               <div className="absolute top-1/2 w-3 h-px bg-gray-200" style={{ left: `${(depth + 1) * 24 + 10}px` }}></div>
                               <Plus size={10} />
                               <span className="text-[10px] font-medium">Add Block</span>
                           </div>
                      </div>
                  )}
              </div>
          );
      });
  };

  return (
    <div className="flex h-screen w-full bg-gray-100 overflow-hidden font-sans text-slate-800">
      
      {/* SIDEBAR */}
      {!isPreview && (
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col shrink-0 z-30 shadow-xl">
          <div className="h-14 border-b flex items-center px-4 font-bold text-lg gap-2">
            <LayoutTemplate className="text-blue-600" /> ShopBuilder AI
          </div>
          
          <div className="flex-1 overflow-hidden relative">
            <div className={`absolute inset-0 flex flex-col transition-transform ${sidebarView === 'list' ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex-1 overflow-y-auto custom-scrollbar pb-20"> {/* pb-20 for fixed bottom button */}
                    <div className="py-2">
                        {sections.map((sec, idx) => {
                            const isExpanded = expandedItems.has(sec.id);
                            const isSelected = selectedId === sec.id;
                            
                            return (
                                <div 
                                    key={sec.id} 
                                    className="border-b border-gray-50 last:border-0 relative"
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, sec.id)}
                                    onDragOver={(e) => handleDragOver(e, sec.id)}
                                    onDragLeave={handleDragLeave}
                                    onDrop={(e) => handleDrop(e, sec.id)}
                                >
                                    {/* Drop Indicator */}
                                    {dragOverId === sec.id && (
                                        <div className={`absolute left-0 right-0 h-0.5 bg-blue-500 z-50 pointer-events-none ${dropPosition === 'above' ? 'top-0' : 'bottom-0'}`} />
                                    )}

                                    <div 
                                        onClick={() => handleSelect(sec.id)}
                                        className={`group flex items-center gap-2 px-3 py-3 text-sm cursor-pointer select-none bg-white z-10 relative
                                            ${isSelected ? 'bg-blue-50 text-blue-700 font-medium' : 'hover:bg-gray-50 text-gray-700'}
                                        `}
                                    >
                                        <div onClick={(e) => toggleExpand(sec.id, e)} className="p-0.5 rounded hover:bg-black/5 text-gray-400 cursor-pointer">
                                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                        </div>
                                        <div className="text-gray-400 cursor-grab active:cursor-grabbing"><GripVertical size={12}/></div>
                                        <div className="text-gray-500">{getIconForType(sec.type)}</div>
                                        <span className="flex-1 capitalize truncate">{sec.type.replace('-', ' ')}</span>
                                        <button onClick={(e) => deleteItem(sec.id, e)} className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded"><Trash2 size={13}/></button>
                                    </div>

                                    {/* Recursive Blocks */}
                                    {isExpanded && (
                                        <div className="bg-gray-50/50 pb-2 border-t border-gray-100 relative">
                                            {/* Vertical Line for Root blocks */}
                                            <div className="absolute top-0 bottom-2 left-[20px] w-px bg-gray-200"></div>

                                            {renderBlockTree(sec.blocks)}
                                            
                                            {/* Add Block to Root of Section (Indented Row) */}
                                            <div 
                                                className="flex items-center gap-2 py-2 pl-8 pr-3 cursor-pointer hover:bg-gray-100/80 text-blue-600/80 hover:text-blue-600 transition-colors relative add-menu-container"
                                            >
                                                {/* Line connection */}
                                                <div className="absolute left-[20px] top-0 bottom-1/2 w-px bg-gray-200"></div>
                                                <div className="absolute left-[20px] top-1/2 w-3 h-px bg-gray-200"></div>
                                                
                                                <button 
                                                    onClick={(e) => toggleMenu(sec.id, e)}
                                                    className="flex items-center gap-1.5 text-xs font-medium w-full"
                                                >
                                                    <Plus size={12} /> Add Block
                                                </button>

                                                {/* MENU DROPDOWN FOR SECTION ROOT */}
                                                {activeMenuId === sec.id && (
                                                    <div className="absolute left-8 top-full mt-1 bg-white shadow-xl border rounded-md p-1 z-50 min-w-[140px] animate-in fade-in zoom-in-95 duration-100">
                                                        <div className="px-2 py-1 text-[10px] font-bold text-gray-400 uppercase border-b mb-1">Add Block</div>
                                                        {['heading', 'text', 'button', 'image', 'input', 'card', 'group'].map(bt => (
                                                            <button key={bt} onClick={(e) => { e.stopPropagation(); addBlock(sec.id, bt as BlockType); }} className="block w-full text-left px-2 py-1.5 text-[11px] hover:bg-blue-50 text-gray-700 rounded capitalize">
                                                                {getIconForType(bt)} <span className="ml-1">{bt}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
                
                {/* FLOATING ADD SECTION BUTTON */}
                <div className="absolute bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur border-t z-20 add-menu-container">
                     {activeMenuId === 'ADD_SECTION' ? (
                         <div className="absolute bottom-16 left-4 right-4 bg-white shadow-2xl border rounded-lg overflow-hidden animate-in slide-in-from-bottom-2 duration-200 flex flex-col max-h-[400px]">
                            <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
                                <span className="font-bold text-xs uppercase text-gray-500">Select Section Type</span>
                                <button onClick={() => setActiveMenuId(null)} className="text-gray-400 hover:text-black"><X size={14}/></button>
                            </div>
                            <div className="overflow-y-auto p-2 grid grid-cols-1 gap-1">
                                {availableSections.map(t => (
                                    <button key={t} onClick={() => addSection(t)} className="flex items-center gap-3 p-2 hover:bg-blue-50 rounded-md text-left group transition-colors">
                                        <div className="p-2 bg-gray-100 text-gray-500 rounded group-hover:bg-white group-hover:text-blue-600 transition-colors">
                                            {getIconForType(t)}
                                        </div>
                                        <div>
                                            <div className="text-sm font-medium text-gray-700 group-hover:text-blue-700 capitalize">{t.replace('-', ' ')}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                         </div>
                     ) : null}
                    
                    <button 
                        onClick={(e) => toggleMenu('ADD_SECTION', e)}
                        className={`w-full py-2.5 rounded-md text-sm font-medium flex items-center justify-center gap-2 transition-all shadow-sm
                            ${activeMenuId === 'ADD_SECTION' ? 'bg-gray-100 text-gray-900' : 'bg-black text-white hover:bg-gray-800'}
                        `}
                    >
                        {activeMenuId === 'ADD_SECTION' ? <X size={16}/> : <Plus size={16}/>}
                        {activeMenuId === 'ADD_SECTION' ? 'Close' : 'Add Section'}
                    </button>
                </div>
            </div>

            {/* EDIT VIEW */}
            <div className={`absolute inset-0 flex flex-col bg-white transition-transform ${sidebarView === 'edit' ? 'translate-x-0' : 'translate-x-full'}`}>
                {selectedSection ? (
                    <SettingsPanel 
                        type="section"
                        data={selectedSection} 
                        onUpdate={(settings) => updateSection(selectedSection.id, settings)}
                        onBack={() => setSidebarView('list')}
                    />
                ) : selectedBlock ? (
                    <SettingsPanel 
                        type="block"
                        data={selectedBlock}
                        onUpdate={(props) => updateBlock(selectedBlock.id, props)}
                        onBack={() => {
                            // Find parent section to navigate back to list or just stay in edit mode
                            setSidebarView('list');
                        }}
                    />
                ) : <div className="p-8 text-center text-gray-400">Nothing selected</div>}
            </div>
          </div>
        </div>
      )}

      {/* CANVAS */}
      <div className="flex-1 flex flex-col min-w-0 bg-gray-100">
        <div className="h-14 bg-white border-b flex items-center justify-between px-6 z-20">
            <div className="flex gap-4">
               {isPreview && <button onClick={() => setIsPreview(false)} className="flex items-center gap-2 text-sm"><Settings size={16}/> Edit</button>}
            </div>
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
                <button onClick={undo} disabled={currentStep===0} className="p-1.5 hover:bg-white rounded disabled:opacity-50"><Undo2 size={16}/></button>
                <button onClick={redo} disabled={currentStep===history.length-1} className="p-1.5 hover:bg-white rounded disabled:opacity-50"><Redo2 size={16}/></button>
                <div className="w-px h-4 bg-gray-300 mx-1"></div>
                <button onClick={() => setIsMobileView(false)} className={`p-1.5 rounded ${!isMobileView ? 'bg-white shadow text-blue-600' : ''}`}><Monitor size={16}/></button>
                <button onClick={() => setIsMobileView(true)} className={`p-1.5 rounded ${isMobileView ? 'bg-white shadow text-blue-600' : ''}`}><Smartphone size={16}/></button>
            </div>
            <div className="flex gap-2">
                <button onClick={() => setIsPreview(!isPreview)} className="flex gap-2 px-3 py-1.5 text-sm hover:bg-gray-100 rounded"><Eye size={16}/> Preview</button>
                <button onClick={handleSave} disabled={!hasUnsavedChanges} className={`flex items-center gap-2 px-4 py-1.5 text-sm font-medium rounded transition-colors shadow-sm ${hasUnsavedChanges ? 'bg-black text-white hover:bg-gray-800' : 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'}`}><Save size={16}/> Save</button>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-8 flex justify-center" onClick={() => setSelectedId(null)}>
            <div className={`bg-white shadow-2xl transition-all duration-300 origin-top ${isMobileView ? 'w-[375px] min-h-[667px]' : 'w-full max-w-[1200px] min-h-full'}`}>
                {sections.map(section => (
                    <div key={section.id}>{renderSection(section)}</div>
                ))}
            </div>
        </div>
      </div>
    </div>
  );
};

export default App;
