export default (schemas) => (req, res, next) => {
  try {
    console.log("========== INCOMING REQUEST ==========");
    console.log("Method:", req.method);
    console.log("URL:", req.originalUrl);
    console.log("Content-Type:", req.headers["content-type"]);
    console.log("Complete body:", JSON.stringify(req.body, null, 2));
    console.log("======================================");

    for (const key of ["params", "query", "body"]) {
      if (schemas[key]) {
        req[key] = schemas[key].parse(req[key]);
      }
    }

    next();
  } catch (err) {
    console.error("Validation error:", err);
    next(err);
  }
};