
import { getMatchContext } from "./services/matchContext.service";

const testMatchContext = async () => {
  try {
    const context = await getMatchContext("demo");

    console.log("\n========== MATCH CONTEXT ==========");
    console.log(JSON.stringify(context, null, 2));
    console.log("===================================\n");
  } catch (error) {
    console.error("Match context test failed:", error);
  } finally {
    process.exit(0);
  }
};

testMatchContext();
