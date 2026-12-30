process.env.PGDATABASE ||= "chatapp_test";
process.env.PGUSER ||= "postgres";
process.env.JWT_SECRET ||= "test-access-secret-with-enough-entropy";
process.env.NODE_ENV = "test";
process.env.MESSAGE_EDIT_RATE_LIMIT_MAX ||= "20";
process.env.MESSAGE_SEND_RATE_LIMIT_MAX ||= "30";
