# -- Nuevo -------------------------------------
FROM nginx:alpine

# Reemplaza la configuración por defecto por la de Troqly
RUN rm -f /etc/nginx/conf.d/default.conf
COPY default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
# -- Fin nuevo ---------------------------------
