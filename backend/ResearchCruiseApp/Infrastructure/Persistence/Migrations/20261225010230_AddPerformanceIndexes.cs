using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ResearchCruiseApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPerformanceIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_UserPublications_UserId",
                table: "UserPublications",
                column: "UserId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_UserEffects_UserId",
                table: "UserEffects",
                column: "UserId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_FormsA_CruiseManagerId",
                table: "FormsA",
                column: "CruiseManagerId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_FormsA_DeputyManagerId",
                table: "FormsA",
                column: "DeputyManagerId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_Cruises_MainCruiseManagerId",
                table: "Cruises",
                column: "MainCruiseManagerId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_Cruises_MainDeputyManagerId",
                table: "Cruises",
                column: "MainDeputyManagerId"
            );

            migrationBuilder.CreateIndex(
                name: "IX_Cruises_ShipUnavailable_Status",
                table: "Cruises",
                columns: new[] { "ShipUnavailable", "Status" }
            );

            migrationBuilder.CreateIndex(
                name: "IX_CruiseApplications_Date_Id",
                table: "CruiseApplications",
                columns: new[] { "Date", "Id" }
            );

            migrationBuilder.CreateIndex(
                name: "IX_CruiseApplications_Status",
                table: "CruiseApplications",
                column: "Status"
            );
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_UserPublications_UserId",
                table: "UserPublications"
            );

            migrationBuilder.DropIndex(name: "IX_UserEffects_UserId", table: "UserEffects");

            migrationBuilder.DropIndex(name: "IX_FormsA_CruiseManagerId", table: "FormsA");

            migrationBuilder.DropIndex(name: "IX_FormsA_DeputyManagerId", table: "FormsA");

            migrationBuilder.DropIndex(name: "IX_Cruises_MainCruiseManagerId", table: "Cruises");

            migrationBuilder.DropIndex(name: "IX_Cruises_MainDeputyManagerId", table: "Cruises");

            migrationBuilder.DropIndex(name: "IX_Cruises_ShipUnavailable_Status", table: "Cruises");

            migrationBuilder.DropIndex(
                name: "IX_CruiseApplications_Date_Id",
                table: "CruiseApplications"
            );

            migrationBuilder.DropIndex(
                name: "IX_CruiseApplications_Status",
                table: "CruiseApplications"
            );
        }
    }
}
