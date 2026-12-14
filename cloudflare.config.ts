export default {
  worker: {
    name: 'rcv-workbench',
    compatibilityDate: '2026-12-14',
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        invocationLogs: true,
      },
      traces: {
        enabled: true,
      },
    },
  },
};
