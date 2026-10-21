// Express request augmentation (PM0.2-S02): the request ID set by the requestId middleware.
declare global {
  namespace Express {
    interface Request {
      id: string;
    }
  }
}

export {};
