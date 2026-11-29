import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { erf, erfc } from './math-gamma/error-function.js';
import { logGamma, logGammaWithSign } from './math-gamma/log-gamma.js';
import { trueGamma } from './math-gamma/true-gamma.js';

const operations = {
  gamma: logGamma,
  lgamma: logGamma,
  tgamma: trueGamma,
  lgamma_r: logGammaWithSign,
  erf,
  erfc,
};

for (const [name, operation] of Object.entries(operations)) {
  defineBuiltin({
    name,
    arity: 0,
    fn(input) {
      if (typeof input !== 'number') throw typeError(input, 'number required');
      return operation(input);
    },
  });
}
