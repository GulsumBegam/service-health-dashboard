const { send, withData } = require('../lib/api-data');
const { buildServices } = require('../lib/metrics');

module.exports = withData((req, res, data) => send(res, 200, {
  services: buildServices(data.rows), notes: data.notes
}));
