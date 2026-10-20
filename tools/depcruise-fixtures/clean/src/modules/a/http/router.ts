import { service } from '../application/service.js';
import { respond } from '../../../shared/http/respond.js';
import { useCase } from '../../../shared/application/use-case.js';
export const router = { service, respond, useCase };
