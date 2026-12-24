
import prisma from "../config/prisma";

export const createDemoMatch = async () => {
  const match = await prisma.match.upsert({
    where: {
      id: "demo",
    },
    update: {},
    create: {
      id: "demo",
      title: "India vs Australia - Live Demo",
      teamA: "India",
      teamB: "Australia",
      status: "LIVE",
    },
  });

  console.log(`🏏 Demo match ready: ${match.title}`);

  return match;
};
