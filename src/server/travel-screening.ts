/**
 * Server function for travel screening.
 *
 * TRV-03: Returns FEIE and itinerant-risk screening results for the
 * default workspace. These are advisory flags, not tax calculations.
 */

import { createServerFn } from "@tanstack/react-start";
import { TravelScreeningService } from "~/services/travel-screening";
import { TripService } from "~/services/trip";
import { WorkspaceService } from "~/services/workspace";

export const getTravelScreening = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const trips = TripService.list(workspace.id);
    return TravelScreeningService.screen(workspace, trips);
  },
);
