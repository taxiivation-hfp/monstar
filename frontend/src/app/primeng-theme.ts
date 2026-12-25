import { definePreset } from '@primeuix/themes';
import { aura } from './primeng-aura';

// Soft message colours, shared by tags and toasts
const tint = (rgb: string) => `rgba(${rgb}, 0.16)`;
const toast = (bg: string, border: string, color: string) => ({
  background: tint(bg),
  borderColor: `rgba(${border}, 0.36)`,
  color,
  detailColor: '{surface.0}',
});

const focusRing = {
  width: '1px',
  style: 'solid',
  color: 'var(--primary-color)',
  offset: '-1px',
};

/** Aura with a white primary on zinc. The site only has a dark theme. */
export const theme = definePreset(aura, {
  semantic: {
    focusRing: { color: 'var(--primary-color)' },
    formField: { focusRing },
    overlay: { modal: { padding: '1.5rem' } },
    colorScheme: {
      dark: {
        primary: {
          color: '{zinc.50}',
          contrastColor: '{slate.950}',
          hoverColor: '{zinc.100}',
          activeColor: '{zinc.200}',
        },
        highlight: {
          background: 'rgba(250, 250, 250, 0.16)',
          focusBackground: 'rgba(250, 250, 250, 0.24)',
        },
        mask: { background: 'rgba(0, 0, 0, 0.4)' },
        formField: {
          borderColor: '{surface.700}',
          hoverBorderColor: '{surface.600}',
          focusBorderColor: '{surface.600}',
        },
        text: { hoverMutedColor: '{surface.0}' },
        content: { hoverBackground: 'rgba(255, 255, 255, 0.03)' },
        list: { option: { focusBackground: 'rgba(255, 255, 255, 0.08)' } },
        navigation: {
          item: {
            focusBackground: 'rgba(255, 255, 255, 0.08)',
            icon: { focusColor: '{surface.0}' },
          },
        },
      },
    },
  },
  components: {
    accordion: {
      panel: { borderColor: '{surface.800}' },
      header: {
        borderRadius: '{content.border.radius}',
        last: { activeBottomBorderRadius: '{content.border.radius}' },
      },
    },
    autocomplete: { list: { padding: '0' } },
    badge: { root: { borderRadius: '10px' } },
    button: {
      root: {
        paddingX: '1rem',
        sm: { paddingX: '0.875rem', paddingY: '0.4375rem' },
      },
    },
    card: {
      body: { padding: '1.5rem', gap: '1rem' },
      title: { fontWeight: '600' },
    },
    carousel: {
      content: { gap: '0' },
      indicatorList: { padding: '1rem 1.5rem 1.5rem 1rem' },
      colorScheme: {
        dark: { indicator: { hoverBackground: '{surface.700}' } },
      },
    },
    chip: {
      root: { paddingY: '0.25rem' },
      colorScheme: { dark: { root: { background: '{surface.700}' } } },
    },
    menu: { list: { gap: '0' } },
    multiselect: {
      list: { padding: '0' },
      option: { focusBackground: '{content.hover.background}' },
    },
    scrollpanel: {
      bar: { borderRadius: '3px' },
      colorScheme: { dark: { bar: { background: '#c1c1c1' } } },
    },
    select: { list: { padding: '0' } },
    tag: {
      root: { fontSize: '0.75rem', padding: '0.25rem 0.4rem' },
      colorScheme: {
        dark: {
          success: { background: tint('34, 197, 94'), color: '{green.500}' },
          info: { background: tint('59, 130, 246'), color: '{blue.500}' },
          warn: { background: tint('234, 179, 8'), color: '{yellow.500}' },
          danger: { background: tint('239, 68, 68'), color: '{red.500}' },
        },
      },
    },
    toast: {
      detail: { fontWeight: '400' },
      colorScheme: {
        dark: {
          info: toast('59, 130, 246', '29, 78, 216', '{blue.500}'),
          success: toast('34, 197, 94', '21, 128, 61', '{green.500}'),
          warn: toast('234, 179, 8', '161, 98, 7', '{yellow.500}'),
          error: toast('239, 68, 68', '185, 28, 28', '{red.500}'),
        },
      },
    },
    toggleswitch: {
      colorScheme: {
        dark: {
          root: {
            background: '{surface.800}',
            hoverBackground: '{surface.800}',
          },
          handle: {
            hoverBackground: '{surface.400}',
            checkedBackground: '{primary.contrast.color}',
            checkedHoverBackground: '{primary.contrast.color}',
          },
        },
      },
    },
  },
});
