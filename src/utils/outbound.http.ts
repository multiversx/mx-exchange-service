import axios from 'axios';

// Backstop for SDK clients that take no axios config, e.g. native auth.
export function disableAxiosRedirects(): void {
    axios.defaults.maxRedirects = 0;
}
