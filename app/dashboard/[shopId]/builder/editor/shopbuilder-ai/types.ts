
// 1. Responsive & Primitives
export type ResponsiveValue<T> = T | { desktop: T; mobile: T; tablet?: T };

export type Alignment = 'left' | 'center' | 'right';
export type VerticalAlignment = 'start' | 'center' | 'end';
export type Width = 'full' | 'wide' | 'normal' | 'narrow';

// 2. Blocks (Atoms)
export type BlockType = 'heading' | 'text' | 'button' | 'image' | 'card' | 'group' | 'input';

export interface BlockData {
  id: string;
  type: BlockType;
  props: Record<string, any>;
  children?: BlockData[];
}

// 3. Sections (Structure)
export type SectionType = 
  | 'hero' 
  | 'media-text' 
  | 'gallery' 
  | 'rich-text' 
  | 'video' 
  | 'newsletter'
  | 'features'
  | 'testimonials'
  | 'pricing'
  | 'faq'
  | 'cta'
  | 'spacer';

export interface SectionSettings {
  // 1. Layout: Structural properties
  layout: {
    width: Width;
    minHeight?: ResponsiveValue<string>;
    verticalAlign?: VerticalAlignment;
    gap?: ResponsiveValue<number>;
  };

  // 2. Background: Visual backdrop
  background: {
    type: 'color' | 'image' | 'video' | 'gradient' | 'none';
    value: string;
    overlay?: string;
    parallax?: boolean;
  };

  // 3. Spacing: Margins and Padding
  spacing: {
    paddingTop: ResponsiveValue<number>;
    paddingBottom: ResponsiveValue<number>;
    marginTop: ResponsiveValue<number>;
    marginBottom: ResponsiveValue<number>;
  };

  // 4. Advanced: Visibility & Classnames
  advanced?: {
    customClass?: string;
    anchorId?: string;
    visibility?: {
      mobile: boolean;
      desktop: boolean;
    };
  };
  
  // Specific settings for legacy/unique section logic (e.g., media position)
  [key: string]: any;
}

export interface SectionData {
  id: string;
  type: SectionType;
  settings: SectionSettings;
  blocks: BlockData[];
}

// 4. Global Theme
export interface Theme {
  id: string;
  name: string;
  colors: {
    primary: string;
    secondary: string;
    background: string;
    text: string;
  };
  sections: SectionData[];
  lastModified: number;
}

export type SidebarView = 'list' | 'edit';
