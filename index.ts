import { registerRootComponent } from 'expo';
import App from './App';
import { withPwa } from './src/pwa';
registerRootComponent(withPwa(App));
