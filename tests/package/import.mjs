import { fileURLToPath } from 'node:url';
import * as graphbase from 'graphbase';
import check from './checks.cjs';

check(graphbase, fileURLToPath(import.meta.resolve('graphbase')), 'index.js');
