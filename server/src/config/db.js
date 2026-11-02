import mongoose from 'mongoose';

export const connectDB = async (uri) => {
  const configuredURI = uri || process.env.MONGODB_URI || process.env.MONGO_URI;

  if (process.env.NODE_ENV === 'production' && !configuredURI) {
    throw new Error(
      '[Database Config Error]: Neither MONGODB_URI nor MONGO_URI is set. Refusing to default to localhost in production.'
    );
  }

  const mongoURI = configuredURI || 'mongodb://localhost:27017/delvo';
  try {
    const conn = await mongoose.connect(mongoURI);
    console.log(`[MongoDB Connected]: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`[MongoDB Connection Error]: ${error.message}`);
    throw error;
  }
};
