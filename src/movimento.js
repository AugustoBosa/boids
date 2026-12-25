// a pessoa (menu de acessibilidade) ou o sistema pede menos movimento?
export const menosMovimento = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-movimento');
