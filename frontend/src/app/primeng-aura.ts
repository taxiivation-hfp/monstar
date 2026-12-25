import accordion from '@primeuix/themes/aura/accordion';
import autocomplete from '@primeuix/themes/aura/autocomplete';
import avatar from '@primeuix/themes/aura/avatar';
import badge from '@primeuix/themes/aura/badge';
import base from '@primeuix/themes/aura/base';
import button from '@primeuix/themes/aura/button';
import card from '@primeuix/themes/aura/card';
import carousel from '@primeuix/themes/aura/carousel';
import checkbox from '@primeuix/themes/aura/checkbox';
import chip from '@primeuix/themes/aura/chip';
import confirmpopup from '@primeuix/themes/aura/confirmpopup';
import css from '@primeuix/themes/aura/css';
import dialog from '@primeuix/themes/aura/dialog';
import divider from '@primeuix/themes/aura/divider';
import iconfield from '@primeuix/themes/aura/iconfield';
import inputnumber from '@primeuix/themes/aura/inputnumber';
import inputtext from '@primeuix/themes/aura/inputtext';
import knob from '@primeuix/themes/aura/knob';
import menu from '@primeuix/themes/aura/menu';
import multiselect from '@primeuix/themes/aura/multiselect';
import paginator from '@primeuix/themes/aura/paginator';
import popover from '@primeuix/themes/aura/popover';
import ripple from '@primeuix/themes/aura/ripple';
import scrollpanel from '@primeuix/themes/aura/scrollpanel';
import select from '@primeuix/themes/aura/select';
import skeleton from '@primeuix/themes/aura/skeleton';
import tag from '@primeuix/themes/aura/tag';
import textarea from '@primeuix/themes/aura/textarea';
import toast from '@primeuix/themes/aura/toast';
import toggleswitch from '@primeuix/themes/aura/toggleswitch';
import toolbar from '@primeuix/themes/aura/toolbar';
import tooltip from '@primeuix/themes/aura/tooltip';

/**
 * Aura with only the PrimeNG parts this app uses, half the size of the whole.
 * A part missing here shows up unstyled: add it when you first use one.
 */
export const aura = {
  ...base,
  // A string, but its type file says otherwise
  css: css as unknown as string,
  components: {
    accordion,
    autocomplete,
    avatar,
    badge,
    button,
    card,
    carousel,
    checkbox,
    chip,
    confirmpopup,
    dialog,
    divider,
    iconfield,
    inputnumber,
    inputtext,
    knob,
    menu,
    multiselect,
    paginator,
    popover,
    ripple,
    scrollpanel,
    select,
    skeleton,
    tag,
    textarea,
    toast,
    toggleswitch,
    toolbar,
    tooltip,
  },
};
