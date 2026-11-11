// Express 4 async errors ko error middleware tak pohanchane ke liye wrapper
export default (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
