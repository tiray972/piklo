
'use client';

import React from 'react';
import { BlockData, BlockType } from '../../types';

interface BlockRendererProps {
  block: BlockData;
  isSelected?: boolean;
  selectedBlockId?: string | null; // Needed for recursive selection check
  onClick: (blockId: string) => void;
  isMobileView?: boolean;
}

const HeadingBlock = ({ props }: { props: any }) => {
  const Tag = props.level || 'h2';
  const sizes: any = { h1: 'text-5xl', h2: 'text-3xl', h3: 'text-2xl', h4: 'text-xl' };
  return (
    <Tag className={`${sizes[Tag]} font-bold mb-4`} style={{ color: props.color, textAlign: props.align }}>
      {props.text || 'Heading'}
    </Tag>
  );
};

const TextBlock = ({ props }: { props: any }) => (
  <div className="prose max-w-none mb-4" style={{ color: props.color, textAlign: props.align, fontSize: props.size === 'lg' ? '1.125rem' : '1rem' }}>
    <p>{props.content || 'Lorem ipsum dolor sit amet.'}</p>
  </div>
);

const ButtonBlock = ({ props }: { props: any }) => {
  const baseClass = "px-6 py-3 rounded-md font-medium transition-all inline-block";
  const variants: any = {
    primary: "bg-black text-white hover:bg-gray-800",
    secondary: "bg-gray-200 text-gray-900 hover:bg-gray-300",
    ghost: "bg-transparent text-black hover:bg-gray-100"
  };
  const alignClass = props.align === 'center' ? 'text-center' : props.align === 'right' ? 'text-right' : 'text-left';
  
  return (
    <div className={alignClass}>
      <button className={`${baseClass} ${variants[props.variant || 'primary']}`}>
        {props.label || 'Button'}
      </button>
    </div>
  );
};

// New Input Block for Newsletters
const InputBlock = ({ props }: { props: any }) => {
  return (
    <div className="w-full mb-4">
      <input 
        type={props.inputType || 'text'} 
        placeholder={props.placeholder || 'Enter text...'} 
        // Added bg-white to explicitly set background color, overriding system dark mode
        className="w-full px-4 py-3 rounded border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>
  );
};

const ImageBlock = ({ props }: { props: any }) => (
  <div className={`overflow-hidden rounded-lg ${props.shadow ? 'shadow-lg' : ''} w-full`} style={{ aspectRatio: props.aspectRatio }}>
    <img src={props.src || 'https://picsum.photos/800/600'} alt="Block" className="w-full h-full object-cover" />
  </div>
);

const CardBlock = ({ props }: { props: any }) => (
  <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow h-full flex flex-col">
    {props.image && <div className="mb-4 overflow-hidden rounded-md"><img src={props.image} alt="" className="w-full h-48 object-cover hover:scale-105 transition-transform duration-500" /></div>}
    <h3 className="text-xl font-bold mb-2 text-gray-900">{props.heading || 'Card Title'}</h3>
    <p className="text-gray-600 mb-4 flex-1">{props.content || 'Card content description goes here.'}</p>
    {props.buttonLabel && <button className="text-blue-600 font-medium hover:underline self-start">{props.buttonLabel} &rarr;</button>}
  </div>
);

// Updated Group Block Component (Supports Flex and Grid)
const GroupBlock = ({ block, selectedBlockId, onClick, isMobileView }: { block: BlockData, selectedBlockId?: string | null, onClick: (id: string) => void, isMobileView?: boolean }) => {
    const { props, children } = block;
    
    // Group Layout Logic
    const bgStyle = props.background?.type === 'image' 
      ? { backgroundImage: `url(${props.background.value})`, backgroundSize: 'cover' }
      : { backgroundColor: props.background?.value || 'transparent' };

    const padding = props.padding || 0;
    const gap = props.gap || 4;

    // Check layout type (flex vs grid)
    const isGrid = props.layout === 'grid';
    
    // Grid Logic
    const gridCols = isMobileView 
        ? (props.columns?.mobile || 1) 
        : (props.columns?.desktop || 3);
    
    const gridStyle: React.CSSProperties = {
        display: 'grid',
        gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
        gap: `${gap * 4}px`,
        width: props.width || '100%'
    };

    // Flex Logic
    // Fix: Map Tailwind class names to valid CSS flex-direction values
    const directionProp = props.direction || 'flex-col';
    const resolvedDirection = isMobileView ? 'flex-col' : directionProp;
    
    const mapFlexDirection = (val: string) => {
        if (val === 'flex-row') return 'row';
        if (val === 'flex-row-reverse') return 'row-reverse';
        if (val === 'flex-col-reverse') return 'column-reverse';
        return 'column'; // Default to column if 'flex-col' or unknown
    };

    const flexStyle: React.CSSProperties = {
        display: 'flex',
        flexDirection: mapFlexDirection(resolvedDirection) as any,
        alignItems: props.alignItems || 'start',
        justifyContent: props.justifyContent || 'start',
        gap: `${gap * 4}px`,
        width: props.width || '100%'
    };

    const containerStyle = isGrid ? gridStyle : flexStyle;

    return (
        <div 
            className={`relative transition-all min-h-[50px]`}
            style={{ 
                ...bgStyle, 
                padding: `${padding}px`,
                ...containerStyle
            }}
        >
            {children && children.map(child => (
                <div key={child.id} className={isGrid ? 'h-full' : 'flex-shrink-0'} style={{ flex: isGrid ? undefined : '0 1 auto' }}>
                     <BlockRenderer 
                        block={child}
                        isSelected={selectedBlockId === child.id}
                        selectedBlockId={selectedBlockId}
                        onClick={onClick}
                        isMobileView={isMobileView}
                    />
                </div>
            ))}
            {(!children || children.length === 0) && <div className="border border-dashed border-gray-300 p-2 text-xs text-center w-full text-gray-400">Empty Group</div>}
        </div>
    );
};

export const BlockRenderer: React.FC<BlockRendererProps> = ({ block, isSelected, selectedBlockId, onClick, isMobileView }) => {
  const handleClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onClick(block.id);
  };

  const renderContent = () => {
    switch (block.type) {
      case 'heading': return <HeadingBlock props={block.props} />;
      case 'text': return <TextBlock props={block.props} />;
      case 'button': return <ButtonBlock props={block.props} />;
      case 'image': return <ImageBlock props={block.props} />;
      case 'card': return <CardBlock props={block.props} />;
      case 'input': return <InputBlock props={block.props} />;
      case 'group': return <GroupBlock block={block} selectedBlockId={selectedBlockId} onClick={onClick} isMobileView={isMobileView} />;
      default: return <div className="p-2 bg-red-100 text-red-500">Unknown Block: {block.type}</div>;
    }
  };

  return (
    <div 
      id={block.id} // Added ID for scrolling functionality
      onClick={handleClick}
      className={`relative transition-all duration-200 
        ${isSelected ? 'ring-2 ring-blue-500 z-10' : block.type !== 'group' ? 'hover:ring-1 hover:ring-blue-300' : ''}
        ${block.type === 'group' ? (isSelected ? 'ring-2 ring-blue-500' : 'hover:ring-1 hover:ring-blue-300 hover:bg-blue-50/10') : ''}
      `}
      style={{ width: block.props.width || '100%' }}
    >
        {/* Label tag for Groups when selected */}
        {block.type === 'group' && isSelected && (
            <div className="absolute -top-3 left-0 bg-blue-500 text-white text-[9px] px-1 rounded-t uppercase font-bold tracking-wider z-20">
                Group
            </div>
        )}
      {renderContent()}
    </div>
  );
};
