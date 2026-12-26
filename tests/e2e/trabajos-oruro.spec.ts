import { test, expect } from "@playwright/test";

test.describe("Trabajos Oruro E2E — Reseñas con seudónimo", () => {
  test("muestra buscador, enlaces Denunciar/Recomendar y no contiene la palabra 'reporte'", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Verifica trabajos y teléfonos antes de postular/i,
      })
    ).toBeVisible();
    await expect(page.getByPlaceholder(/Busca por celular/i)).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Denunciar un trabajo/i })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Recomendar un trabajo/i })
    ).toBeVisible();

    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toLowerCase()).not.toContain("reporte");
  });

  test("páginas /denunciar y /recomendar no tienen selector de tipo y enlazan a /pautas", async ({
    page,
  }) => {
    await page.goto("/denunciar");
    await expect(
      page.getByRole("heading", { name: /Registrar Denuncia/i })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Lee las pautas/i })
    ).toHaveAttribute("href", "/pautas");
    await expect(
      page.getByText(/obligatorias en denuncias/i)
    ).toBeVisible();
    await expect(page.getByLabel("Mes")).toBeVisible();
    await expect(page.getByLabel("Año")).toBeVisible();
    await expect(page.getByLabel("Mes").locator("option", { hasText: "Enero" })).toHaveCount(1);
    await expect(page.getByLabel("Mes").locator("option", { hasText: "Diciembre" })).toHaveCount(1);
    expect((await page.locator("body").innerText()).toLowerCase()).not.toContain(
      "reporte"
    );
    expect(await page.locator("body").innerText()).not.toContain("YYYY-MM");

    await page.goto("/recomendar");
    await expect(
      page.getByRole("heading", { name: /Registrar Recomendación/i })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Lee las pautas/i })
    ).toHaveAttribute("href", "/pautas");
    await expect(
      page.getByText(/opcionales en recomendaciones/i)
    ).toBeVisible();
    await expect(page.getByLabel("Mes")).toBeVisible();
    await expect(page.getByLabel("Año")).toBeVisible();
    expect((await page.locator("body").innerText()).toLowerCase()).not.toContain(
      "reporte"
    );
    expect(await page.locator("body").innerText()).not.toContain("YYYY-MM");
  });

  test("página /pautas muestra las recomendaciones de publicación", async ({
    page,
  }) => {
    await page.goto("/pautas");
    await expect(
      page.getByRole("heading", { name: /Pautas de publicación/i })
    ).toBeVisible();
    await expect(page.getByText(/esperar 3 meses/i)).toBeVisible();
    await expect(page.getByText(/mes y año/i)).toBeVisible();
    expect((await page.locator("body").innerText()).toLowerCase()).not.toContain(
      "reporte"
    );
  });

  test("permite seleccionar los 7 días y horario tipo alarma en nueva oferta", async ({
    page,
  }) => {
    await page.goto("/ofertas/nueva");
    const mondayBtn = page.getByTitle("Lunes");
    await mondayBtn.click();
    await expect(page.getByText("Hora de entrada")).toBeVisible();
    await expect(page.getByText("Hora de salida")).toBeVisible();
    expect((await page.locator("body").innerText()).toLowerCase()).not.toContain(
      "evidencia"
    );
  });

  test("redirecciona /admin si el usuario no es administrador", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL("/");
  });
});
